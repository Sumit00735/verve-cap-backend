import { Injectable } from '@nestjs/common';
import { MatterRole, UserStatus } from '@prisma/client';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import { MatterPolicyService } from '../../core/matter-access/matter-policy.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import type { AddMatterMemberInput } from './dto/add-matter-member.dto';
import type { UpdateMatterMemberInput } from './dto/update-matter-member.dto';

@Injectable()
export class MatterMembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: MatterPolicyService,
    private readonly activity: ActivityLogService,
  ) {}

  async list(actor: SessionUser, matterId: string) {
    await this.requireMatterView(actor, matterId);

    const rows = await this.prisma.matterMember.findMany({
      where: { matterId, revokedAt: null },
      orderBy: { createdAt: 'asc' },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });

    return {
      items: rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        matterRole: row.matterRole,
        user: row.user,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  async add(actor: SessionUser, matterId: string, input: AddMatterMemberInput) {
    await this.requireMatterManage(actor, matterId);

    const matter = await this.prisma.matter.findUnique({
      where: { id: matterId },
      select: { id: true },
    });
    if (!matter) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const user = input.userId
      ? await this.prisma.user.findUnique({
          where: { id: input.userId },
          select: { id: true, status: true },
        })
      : await this.prisma.user.findUnique({
          where: { email: input.email!.toLowerCase() },
          select: { id: true, status: true },
        });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new AppException('not_found', 'Not found', 404);
    }
    const targetUserId = user.id;

    const existing = await this.prisma.matterMember.findUnique({
      where: { matterId_userId: { matterId, userId: targetUserId } },
    });

    if (existing && !existing.revokedAt) {
      throw new AppException(
        'duplicate_member',
        'User is already on this matter',
        409,
      );
    }

    const member = existing
      ? await this.prisma.matterMember.update({
          where: { id: existing.id },
          data: {
            matterRole: input.matterRole,
            revokedAt: null,
            invitedById: actor.id,
          },
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
        })
      : await this.prisma.matterMember.create({
          data: {
            matterId,
            userId: targetUserId,
            matterRole: input.matterRole,
            invitedById: actor.id,
          },
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
        });

    await this.activity.record({
      actorId: actor.id,
      action: 'matter.member.added',
      targetType: 'matter',
      targetId: matterId,
      detail: `${targetUserId}:${input.matterRole}`,
    });

    return {
      id: member.id,
      userId: member.userId,
      matterRole: member.matterRole,
      user: member.user,
      createdAt: member.createdAt.toISOString(),
    };
  }

  async update(
    actor: SessionUser,
    matterId: string,
    memberUserId: string,
    input: UpdateMatterMemberInput,
  ) {
    await this.requireMatterManage(actor, matterId);

    const member = await this.prisma.matterMember.findUnique({
      where: { matterId_userId: { matterId, userId: memberUserId } },
    });
    if (!member || member.revokedAt) {
      throw new AppException('not_found', 'Not found', 404);
    }

    if (
      member.matterRole === MatterRole.MATTER_OWNER &&
      input.matterRole !== MatterRole.MATTER_OWNER
    ) {
      await this.assertAnotherOwner(matterId, memberUserId);
    }

    const updated = await this.prisma.matterMember.update({
      where: { id: member.id },
      data: { matterRole: input.matterRole },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });

    await this.activity.record({
      actorId: actor.id,
      action: 'matter.member.updated',
      targetType: 'matter',
      targetId: matterId,
      detail: `${memberUserId}:${input.matterRole}`,
    });

    return {
      id: updated.id,
      userId: updated.userId,
      matterRole: updated.matterRole,
      user: updated.user,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async revoke(actor: SessionUser, matterId: string, memberUserId: string) {
    await this.requireMatterManage(actor, matterId);

    const member = await this.prisma.matterMember.findUnique({
      where: { matterId_userId: { matterId, userId: memberUserId } },
    });
    if (!member || member.revokedAt) {
      throw new AppException('not_found', 'Not found', 404);
    }

    if (member.matterRole === MatterRole.MATTER_OWNER) {
      await this.assertAnotherOwner(matterId, memberUserId);
    }

    await this.prisma.matterMember.update({
      where: { id: member.id },
      data: { revokedAt: new Date() },
    });

    await this.activity.record({
      actorId: actor.id,
      action: 'matter.member.revoked',
      targetType: 'matter',
      targetId: matterId,
      detail: memberUserId,
    });

    return { ok: true as const };
  }

  private async requireMatterView(
    actor: SessionUser,
    matterId: string,
  ): Promise<void> {
    const matter = await this.prisma.matter.findUnique({
      where: { id: matterId },
      select: { id: true },
    });
    if (!matter) {
      throw new AppException('not_found', 'Not found', 404);
    }
    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (!this.policy.can(actor, 'view', { matterId, membership })) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }

  private async requireMatterManage(
    actor: SessionUser,
    matterId: string,
  ): Promise<void> {
    const matter = await this.prisma.matter.findUnique({
      where: { id: matterId },
      select: { id: true },
    });
    if (!matter) {
      throw new AppException('not_found', 'Not found', 404);
    }
    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (!this.policy.can(actor, 'manage', { matterId, membership })) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }

  private async assertAnotherOwner(
    matterId: string,
    excludingUserId: string,
  ): Promise<void> {
    const otherOwners = await this.prisma.matterMember.count({
      where: {
        matterId,
        revokedAt: null,
        matterRole: MatterRole.MATTER_OWNER,
        userId: { not: excludingUserId },
      },
    });
    if (otherOwners === 0) {
      throw new AppException(
        'last_owner',
        'At least one matter owner is required',
        409,
      );
    }
  }
}