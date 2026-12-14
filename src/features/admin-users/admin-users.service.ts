import { Injectable } from '@nestjs/common';
import { Prisma, UserCategory, UserRole, UserStatus, UserSubRole } from '@prisma/client';
import { FastifyReply, FastifyRequest } from 'fastify';
import { SessionUser } from '../../core/auth/auth.types';
import { SessionService } from '../../core/auth/session.service';
import { AppException } from '../../core/errors/app.exception';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { EmailOutboxService } from '../notifications/email-outbox.service';
import {
  indianMobilePattern,
  normalizeContact,
} from '../auth-registration/registration-taxonomy';
import type { UpdateAdminUserProfileInput } from './dto/update-admin-user-profile.dto';

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly activity: ActivityLogService,
    private readonly mail: EmailOutboxService,
  ) {}

  async list(params: {
    limit: number;
    cursor?: string;
    status?: UserStatus;
    role?: UserRole;
    category?: UserCategory;
    subRole?: UserSubRole;
    query?: string;
    approval?: 'pending' | 'approved' | 'rejected';
  }) {
    const where: Prisma.UserWhereInput = {};
    const approvalStatus =
      params.approval === 'pending'
        ? UserStatus.PENDING
        : params.approval === 'approved'
          ? UserStatus.ACTIVE
          : params.approval === 'rejected'
            ? UserStatus.REJECTED
            : undefined;
    if (approvalStatus && params.status && approvalStatus !== params.status) {
      where.id = { in: [] };
    } else if (approvalStatus && params.status) {
      where.status = params.status;
    } else if (approvalStatus) {
      where.status = approvalStatus;
    } else if (params.status) {
      where.status = params.status;
    }
    if (params.role) {
      where.role = params.role;
    }
    if (params.category) {
      where.category = params.category;
    }
    if (params.subRole) {
      where.subRole = params.subRole;
    }
    if (params.query?.trim()) {
      const q = params.query.trim();
      where.OR = [
        { email: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
        { company: { contains: q, mode: 'insensitive' } },
        { contact: { contains: q } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        take: params.limit + 1,
        orderBy: { createdAt: 'desc' },
        ...(params.cursor
          ? { cursor: { id: params.cursor }, skip: 1 }
          : undefined),
        select: {
          id: true,
          email: true,
          name: true,
          company: true,
          contact: true,
          status: true,
          role: true,
          category: true,
          subRole: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    const hasMore = rows.length > params.limit;
    const items = hasMore ? rows.slice(0, params.limit) : rows;
    const userIds = items.map((item) => item.id);
    const lastSessions =
      userIds.length > 0
        ? await this.prisma.refreshToken.groupBy({
            by: ['userId'],
            where: { userId: { in: userIds } },
            _max: { createdAt: true },
          })
        : [];
    const lastLoginByUser = new Map(
      lastSessions.map((row) => [row.userId, row._max.createdAt]),
    );

    return {
      items: items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
        lastLoginAt:
          lastLoginByUser.get(item.id)?.toISOString() ?? null,
      })),
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
      total,
    };
  }

  async updateStatus(
    actor: SessionUser,
    userId: string,
    status: UserStatus,
  ): Promise<{ id: string; status: UserStatus }> {
    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) {
      throw new AppException('not_found', 'Not found', 404);
    }

    if (target.role === UserRole.ADMIN && status !== UserStatus.ACTIVE) {
      throw new AppException('bad_request', 'Cannot change admin status', 400);
    }

    if (target.status === UserStatus.PENDING) {
      if (status !== UserStatus.ACTIVE && status !== UserStatus.REJECTED) {
        throw new AppException(
          'bad_request',
          'Pending accounts can be approved or rejected',
          400,
        );
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { status },
    });

    if (
      status === UserStatus.SUSPENDED ||
      status === UserStatus.DEACTIVATED ||
      status === UserStatus.REJECTED
    ) {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.activity.record({
      actorId: actor.id,
      action: 'user.status_changed',
      targetType: 'user',
      targetId: userId,
      detail: `${target.status} -> ${status}`,
    });

    if (status === UserStatus.ACTIVE && target.status === UserStatus.PENDING) {
      await this.mail.enqueue('account_approved', {
        name: updated.name,
        email: updated.email,
      });
    }
    if (status === UserStatus.REJECTED) {
      await this.mail.enqueue('account_rejected', {
        name: updated.name,
        email: updated.email,
      });
    }

    return { id: updated.id, status: updated.status };
  }

  async updateRole(
    actor: SessionUser,
    userId: string,
    role: UserRole,
  ): Promise<{ id: string; role: UserRole }> {
    if (actor.id === userId) {
      throw new AppException(
        'bad_request',
        'You cannot change your own role',
        400,
      );
    }

    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) {
      throw new AppException('not_found', 'Not found', 404);
    }

    if (target.status !== UserStatus.ACTIVE) {
      throw new AppException(
        'bad_request',
        'Only active accounts can have roles assigned',
        400,
      );
    }

    if (target.role === role) {
      return { id: target.id, role: target.role };
    }

    if (target.role === UserRole.ADMIN && role === UserRole.USER) {
      const adminCount = await this.prisma.user.count({
        where: { role: UserRole.ADMIN, status: UserStatus.ACTIVE },
      });
      if (adminCount <= 1) {
        throw new AppException(
          'bad_request',
          'At least one admin account must remain',
          400,
        );
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { role },
    });

    await this.activity.record({
      actorId: actor.id,
      action: 'user.role_changed',
      targetType: 'user',
      targetId: userId,
      detail: `${target.role} -> ${role}`,
    });

    return { id: updated.id, role: updated.role };
  }

  async updateProfile(
    actor: SessionUser,
    userId: string,
    input: UpdateAdminUserProfileInput,
  ) {
    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const contact = normalizeContact(input.contact);
    if (!indianMobilePattern.test(contact)) {
      throw new AppException(
        'bad_request',
        'Enter a 10-digit Indian mobile number',
        400,
      );
    }

    try {
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: {
          name: input.name,
          company: input.company,
          contact,
        },
        select: {
          id: true,
          email: true,
          name: true,
          company: true,
          contact: true,
          status: true,
          role: true,
          category: true,
          subRole: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await this.activity.record({
        actorId: actor.id,
        action: 'user.profile_updated',
        targetType: 'user',
        targetId: userId,
        detail: target.email,
      });

      return {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const targetFields = Array.isArray(error.meta?.target)
          ? error.meta.target.join(',')
          : String(error.meta?.target ?? '');
        if (targetFields.includes('contact')) {
          throw new AppException(
            'duplicate_contact',
            'That mobile number is already registered',
            409,
          );
        }
      }
      throw error;
    }
  }

  async impersonate(
    actor: SessionUser,
    userId: string,
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<{ user: ReturnType<SessionService['toSessionUser']> }> {
    if (actor.impersonatorId) {
      throw new AppException(
        'bad_request',
        'Stop impersonation before switching users',
        400,
      );
    }

    if (actor.id === userId) {
      throw new AppException('bad_request', 'Cannot impersonate yourself', 400);
    }

    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) {
      throw new AppException('not_found', 'Not found', 404);
    }

    if (target.role === UserRole.ADMIN) {
      throw new AppException(
        'bad_request',
        'Admin accounts cannot be impersonated',
        400,
      );
    }

    await this.sessions.startImpersonation(
      request,
      reply,
      target,
      actor.id,
    );

    await this.activity.record({
      actorId: actor.id,
      action: 'user.impersonation_started',
      targetType: 'user',
      targetId: target.id,
      detail: target.email,
    });

    const impersonatorId = actor.id;
    return {
      user: this.sessions.toSessionUser(target, impersonatorId),
    };
  }
}
