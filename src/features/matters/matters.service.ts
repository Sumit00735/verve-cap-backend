import { Injectable } from '@nestjs/common';
import { MatterRole, MatterStatus, Prisma, UserRole } from '@prisma/client';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import { MatterPolicyService } from '../../core/matter-access/matter-policy.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import type { CreateMatterInput } from './dto/create-matter.dto';
import type { UpdateMatterInput } from './dto/update-matter.dto';
import { assertMatterStatusTransition } from './matter-status.transitions';

@Injectable()
export class MattersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: MatterPolicyService,
    private readonly activity: ActivityLogService,
  ) {}

  async list(
    actor: SessionUser,
    params: {
      limit: number;
      cursor?: string;
      q?: string;
      status?: MatterStatus;
    },
  ) {
    const scope: Prisma.MatterWhereInput =
      actor.role === UserRole.ADMIN
        ? {}
        : {
            members: {
              some: {
                userId: actor.id,
                revokedAt: null,
              },
            },
          };
    const search = params.q?.trim();
    const where: Prisma.MatterWhereInput = {
      ...scope,
      ...(params.status ? { status: params.status } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { reference: { contains: search, mode: 'insensitive' } },
              { company: { name: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.matter.findMany({
        where,
        take: params.limit + 1,
        orderBy: { updatedAt: 'desc' },
        ...(params.cursor
          ? { cursor: { id: params.cursor }, skip: 1 }
          : undefined),
        include: {
          company: { select: { id: true, name: true } },
          owner: { select: { id: true, name: true } },
        },
      }),
      this.prisma.matter.count({ where }),
    ]);

    const hasMore = rows.length > params.limit;
    const items = hasMore ? rows.slice(0, params.limit) : rows;

    return {
      items: items.map((row) => this.toSummary(row)),
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
      total,
    };
  }

  async getById(actor: SessionUser, matterId: string) {
    const matter = await this.prisma.matter.findUnique({
      where: { id: matterId },
      include: {
        company: { select: { id: true, name: true } },
      },
    });
    if (!matter) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (!this.policy.can(actor, 'view', { matterId, membership })) {
      throw new AppException('not_found', 'Not found', 404);
    }

    return this.toDetail(matter);
  }

  async create(actor: SessionUser, input: CreateMatterInput) {
    if (
      actor.role !== UserRole.ADMIN &&
      actor.role !== UserRole.STAFF &&
      actor.role !== UserRole.USER
    ) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const company = await this.prisma.company.findUnique({
      where: { id: input.companyId },
    });
    if (!company) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const matter = await this.prisma.$transaction(async (tx) => {
      const created = await tx.matter.create({
        data: {
          name: input.name,
          companyId: input.companyId,
          reference: input.reference,
          description: input.description,
          ownerId: actor.id,
          startDate: input.startDate ? new Date(input.startDate) : undefined,
          endDate: input.endDate ? new Date(input.endDate) : undefined,
        },
        include: {
          company: { select: { id: true, name: true } },
        },
      });

      await tx.matterMember.create({
        data: {
          matterId: created.id,
          userId: actor.id,
          matterRole: MatterRole.MATTER_OWNER,
          invitedById: actor.id,
        },
      });

      return created;
    });

    await this.activity.record({
      actorId: actor.id,
      action: 'matter.created',
      targetType: 'matter',
      targetId: matter.id,
      detail: matter.name,
    });

    return this.toDetail(matter);
  }

  async update(actor: SessionUser, matterId: string, input: UpdateMatterInput) {
    const existing = await this.prisma.matter.findUnique({
      where: { id: matterId },
    });
    if (!existing) {
      throw new AppException('not_found', 'Not found', 404);
    }

    await this.requireAction(actor, matterId, 'manage');

    if (input.status) {
      assertMatterStatusTransition(existing.status, input.status);
    }

    const archivedAt =
      input.status === MatterStatus.ARCHIVED
        ? new Date()
        : input.status && existing.archivedAt
          ? null
          : undefined;

    const updated = await this.prisma.matter.update({
      where: { id: matterId },
      data: {
        name: input.name,
        reference: input.reference,
        description: input.description,
        status: input.status,
        startDate:
          input.startDate === undefined
            ? undefined
            : input.startDate
              ? new Date(input.startDate)
              : null,
        endDate:
          input.endDate === undefined
            ? undefined
            : input.endDate
              ? new Date(input.endDate)
              : null,
        ...(archivedAt !== undefined ? { archivedAt } : {}),
      },
      include: {
        company: { select: { id: true, name: true } },
      },
    });

    await this.activity.record({
      actorId: actor.id,
      action: 'matter.updated',
      targetType: 'matter',
      targetId: matterId,
      detail: input.status ? `status:${input.status}` : 'fields',
    });

    return this.toDetail(updated);
  }

  private async requireAction(
    actor: SessionUser,
    matterId: string,
    action: 'view' | 'manage',
  ): Promise<void> {
    const membership = await this.policy.loadMembership(matterId, actor.id);
    const allowed = this.policy.can(actor, action, { matterId, membership });
    if (!allowed) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }

  private toSummary(
    row: {
      id: string;
      name: string;
      status: MatterStatus;
      reference: string | null;
      updatedAt: Date;
      company: { id: string; name: string };
      owner: { id: string; name: string };
    },
  ) {
    return {
      id: row.id,
      name: row.name,
      status: row.status,
      reference: row.reference,
      company: row.company,
      owner: row.owner,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toDetail(
    row: {
      id: string;
      name: string;
      companyId: string;
      reference: string | null;
      description: string | null;
      ownerId: string;
      status: MatterStatus;
      startDate: Date | null;
      endDate: Date | null;
      archivedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      company: { id: string; name: string };
    },
  ) {
    return {
      id: row.id,
      name: row.name,
      companyId: row.companyId,
      company: row.company,
      reference: row.reference,
      description: row.description,
      ownerId: row.ownerId,
      status: row.status,
      startDate: row.startDate?.toISOString() ?? null,
      endDate: row.endDate?.toISOString() ?? null,
      archivedAt: row.archivedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}