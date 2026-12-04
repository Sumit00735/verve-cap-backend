import { Injectable } from '@nestjs/common';
import {
  DdRequestStatus,
  Prisma,
  UserRole,
  UserStatus,
} from '@prisma/client';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import { MatterPolicyService } from '../../core/matter-access/matter-policy.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import {
  assertCanComment,
  assertMatterManage,
  assertMatterView,
  assertStatusChangeAllowed,
} from './dd-matter-access';
import type { CreateDdCommentInput } from './dto/create-dd-comment.dto';
import type { CreateDdListInput } from './dto/create-dd-list.dto';
import type { CreateDdRequestInput } from './dto/create-dd-request.dto';
import type { UpdateDdListInput } from './dto/update-dd-list.dto';
import type { UpdateDdRequestInput } from './dto/update-dd-request.dto';

@Injectable()
export class DdService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: MatterPolicyService,
    private readonly activity: ActivityLogService,
  ) {}

  async listLists(actor: SessionUser, matterId: string) {
    await assertMatterView(this.policy, actor, matterId);
    const rows = await this.prisma.ddList.findMany({
      where: { matterId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return {
      items: rows.map((row) => this.toList(row)),
    };
  }

  async createList(
    actor: SessionUser,
    matterId: string,
    input: CreateDdListInput,
  ) {
    await this.ensureMatterExists(matterId);
    await assertMatterManage(this.policy, actor, matterId);
    const row = await this.prisma.ddList.create({
      data: {
        matterId,
        name: input.name,
        sortOrder: input.sortOrder ?? 0,
      },
    });
    await this.activity.record({
      actorId: actor.id,
      action: 'dd.list.created',
      targetType: 'matter',
      targetId: matterId,
      detail: row.name,
    });
    return this.toList(row);
  }

  async updateList(
    actor: SessionUser,
    matterId: string,
    listId: string,
    input: UpdateDdListInput,
  ) {
    await assertMatterManage(this.policy, actor, matterId);
    const existing = await this.prisma.ddList.findFirst({
      where: { id: listId, matterId },
    });
    if (!existing) {
      throw new AppException('not_found', 'Not found', 404);
    }
    const row = await this.prisma.ddList.update({
      where: { id: listId },
      data: {
        name: input.name,
        sortOrder: input.sortOrder,
      },
    });
    return this.toList(row);
  }

  async deleteList(actor: SessionUser, matterId: string, listId: string) {
    await assertMatterManage(this.policy, actor, matterId);
    const existing = await this.prisma.ddList.findFirst({
      where: { id: listId, matterId },
    });
    if (!existing) {
      throw new AppException('not_found', 'Not found', 404);
    }
    await this.prisma.ddList.delete({ where: { id: listId } });
    return { ok: true as const };
  }

  async listRequests(
    actor: SessionUser,
    matterId: string,
    params: {
      limit: number;
      cursor?: string;
      listId?: string;
      status?: DdRequestStatus;
      category?: string;
    },
  ) {
    await assertMatterView(this.policy, actor, matterId);
    const where: Prisma.DdRequestWhereInput = {
      matterId,
      ...(params.listId ? { listId: params.listId } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.category ? { category: params.category } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.ddRequest.findMany({
        where,
        take: params.limit + 1,
        orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }],
        ...(params.cursor
          ? { cursor: { id: params.cursor }, skip: 1 }
          : undefined),
        include: {
          assignee: { select: { id: true, name: true, email: true } },
        },
      }),
      this.prisma.ddRequest.count({ where }),
    ]);
    const hasMore = rows.length > params.limit;
    const items = hasMore ? rows.slice(0, params.limit) : rows;
    return {
      items: items.map((row) => this.toRequest(row)),
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
      total,
    };
  }

  async inbox(
    actor: SessionUser,
    params: {
      limit: number;
      cursor?: string;
      matterId?: string;
      status?: DdRequestStatus;
      assignedToMe?: boolean;
    },
  ) {
    const matterScope: Prisma.DdRequestWhereInput =
      actor.role === UserRole.ADMIN
        ? params.matterId
          ? { matterId: params.matterId }
          : {}
        : {
            matter: {
              members: {
                some: { userId: actor.id, revokedAt: null },
              },
            },
            ...(params.matterId ? { matterId: params.matterId } : {}),
          };

    const where: Prisma.DdRequestWhereInput = {
      ...matterScope,
      ...(params.status ? { status: params.status } : {}),
      ...(params.assignedToMe ? { assigneeId: actor.id } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.ddRequest.findMany({
        where,
        take: params.limit + 1,
        orderBy: { updatedAt: 'desc' },
        ...(params.cursor
          ? { cursor: { id: params.cursor }, skip: 1 }
          : undefined),
        include: {
          assignee: { select: { id: true, name: true, email: true } },
          matter: { select: { id: true, name: true } },
        },
      }),
      this.prisma.ddRequest.count({ where }),
    ]);
    const hasMore = rows.length > params.limit;
    const items = hasMore ? rows.slice(0, params.limit) : rows;
    return {
      items: items.map((row) => this.toInboxRequest(row)),
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
      total,
    };
  }

  async getRequest(actor: SessionUser, matterId: string, requestId: string) {
    await assertMatterView(this.policy, actor, matterId);
    const row = await this.prisma.ddRequest.findFirst({
      where: { id: requestId, matterId },
      include: {
        assignee: { select: { id: true, name: true, email: true } },
      },
    });
    if (!row) {
      throw new AppException('not_found', 'Not found', 404);
    }
    return this.toRequest(row);
  }

  async createRequest(
    actor: SessionUser,
    matterId: string,
    input: CreateDdRequestInput,
  ) {
    await this.ensureMatterExists(matterId);
    await assertMatterManage(this.policy, actor, matterId);
    if (input.listId) {
      await this.ensureListOnMatter(matterId, input.listId);
    }
    if (input.assigneeId) {
      await this.ensureActiveMatterMember(matterId, input.assigneeId);
    }

    const row = await this.prisma.ddRequest.create({
      data: {
        matterId,
        listId: input.listId,
        category: input.category,
        title: input.title,
        description: input.description,
        assigneeId: input.assigneeId,
        dueDate: input.dueDate ? new Date(input.dueDate) : undefined,
        sortOrder: input.sortOrder ?? 0,
      },
      include: {
        assignee: { select: { id: true, name: true, email: true } },
      },
    });

    await this.activity.record({
      actorId: actor.id,
      action: 'dd.request.created',
      targetType: 'matter',
      targetId: matterId,
      detail: row.title,
    });

    return this.toRequest(row);
  }

  async updateRequest(
    actor: SessionUser,
    matterId: string,
    requestId: string,
    input: UpdateDdRequestInput,
  ) {
    const membership = await assertMatterView(this.policy, actor, matterId);
    const existing = await this.prisma.ddRequest.findFirst({
      where: { id: requestId, matterId },
    });
    if (!existing) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const statusChange = input.status;
    const fieldChange =
      input.listId !== undefined ||
      input.category !== undefined ||
      input.title !== undefined ||
      input.description !== undefined ||
      input.assigneeId !== undefined ||
      input.dueDate !== undefined ||
      input.sortOrder !== undefined;

    if (fieldChange) {
      await assertMatterManage(this.policy, actor, matterId);
    }

    if (statusChange) {
      assertStatusChangeAllowed(
        this.policy,
        actor,
        matterId,
        membership,
        existing,
        statusChange,
      );
    }

    if (input.listId) {
      await this.ensureListOnMatter(matterId, input.listId);
    }
    if (input.assigneeId) {
      await this.ensureActiveMatterMember(matterId, input.assigneeId);
    }

    const row = await this.prisma.ddRequest.update({
      where: { id: requestId },
      data: {
        listId: input.listId,
        category: input.category,
        title: input.title,
        description: input.description,
        assigneeId: input.assigneeId,
        status: input.status,
        sortOrder: input.sortOrder,
        dueDate:
          input.dueDate === undefined
            ? undefined
            : input.dueDate
              ? new Date(input.dueDate)
              : null,
      },
      include: {
        assignee: { select: { id: true, name: true, email: true } },
      },
    });

    if (statusChange && statusChange !== existing.status) {
      await this.activity.record({
        actorId: actor.id,
        action: 'dd.request.status',
        targetType: 'matter',
        targetId: matterId,
        detail: `${requestId}:${statusChange}`,
      });
    }

    return this.toRequest(row);
  }

  async progress(actor: SessionUser, matterId: string) {
    await assertMatterView(this.policy, actor, matterId);
    const now = new Date();
    const [total, completed, overdue, byStatus] = await Promise.all([
      this.prisma.ddRequest.count({ where: { matterId } }),
      this.prisma.ddRequest.count({
        where: { matterId, status: DdRequestStatus.COMPLETED },
      }),
      this.prisma.ddRequest.count({
        where: {
          matterId,
          dueDate: { lt: now },
          status: { not: DdRequestStatus.COMPLETED },
        },
      }),
      this.prisma.ddRequest.groupBy({
        by: ['status'],
        where: { matterId },
        _count: { _all: true },
      }),
    ]);

    const statusCounts = Object.fromEntries(
      byStatus.map((row) => [row.status, row._count._all]),
    ) as Record<string, number>;

    const percentComplete =
      total === 0 ? 0 : Math.round((completed / total) * 100);

    return {
      total,
      completed,
      overdue,
      percentComplete,
      statusCounts,
    };
  }

  async listComments(
    actor: SessionUser,
    matterId: string,
    requestId: string,
  ) {
    const membership = await assertMatterView(this.policy, actor, matterId);
    assertCanComment(this.policy, actor, matterId, membership);
    const request = await this.prisma.ddRequest.findFirst({
      where: { id: requestId, matterId },
      select: { id: true },
    });
    if (!request) {
      throw new AppException('not_found', 'Not found', 404);
    }
    const rows = await this.prisma.ddRequestComment.findMany({
      where: { requestId },
      orderBy: { createdAt: 'asc' },
      include: {
        author: { select: { id: true, name: true, email: true } },
      },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        body: row.body,
        author: row.author,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  async addComment(
    actor: SessionUser,
    matterId: string,
    requestId: string,
    input: CreateDdCommentInput,
  ) {
    const membership = await assertMatterView(this.policy, actor, matterId);
    assertCanComment(this.policy, actor, matterId, membership);
    const request = await this.prisma.ddRequest.findFirst({
      where: { id: requestId, matterId },
      select: { id: true },
    });
    if (!request) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const row = await this.prisma.ddRequestComment.create({
      data: {
        requestId,
        authorId: actor.id,
        body: input.body,
      },
      include: {
        author: { select: { id: true, name: true, email: true } },
      },
    });

    await this.activity.record({
      actorId: actor.id,
      action: 'dd.request.comment',
      targetType: 'matter',
      targetId: matterId,
      detail: requestId,
    });

    return {
      id: row.id,
      body: row.body,
      author: row.author,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private async ensureMatterExists(matterId: string): Promise<void> {
    const matter = await this.prisma.matter.findUnique({
      where: { id: matterId },
      select: { id: true },
    });
    if (!matter) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }

  private async ensureListOnMatter(
    matterId: string,
    listId: string,
  ): Promise<void> {
    const list = await this.prisma.ddList.findFirst({
      where: { id: listId, matterId },
    });
    if (!list) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }

  private async ensureActiveMatterMember(
    matterId: string,
    userId: string,
  ): Promise<void> {
    const member = await this.prisma.matterMember.findFirst({
      where: { matterId, userId, revokedAt: null },
    });
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    });
    if (!member || !user || user.status !== UserStatus.ACTIVE) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }

  private toList(row: {
    id: string;
    matterId: string;
    name: string;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: row.id,
      matterId: row.matterId,
      name: row.name,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toRequest(row: {
    id: string;
    matterId: string;
    listId: string | null;
    category: string;
    title: string;
    description: string | null;
    assigneeId: string | null;
    dueDate: Date | null;
    status: DdRequestStatus;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
    assignee: { id: string; name: string; email: string } | null;
  }) {
    return {
      id: row.id,
      matterId: row.matterId,
      listId: row.listId,
      category: row.category,
      title: row.title,
      description: row.description,
      assigneeId: row.assigneeId,
      assignee: row.assignee,
      dueDate: row.dueDate?.toISOString() ?? null,
      status: row.status,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toInboxRequest(row: {
    id: string;
    matterId: string;
    listId: string | null;
    category: string;
    title: string;
    description: string | null;
    assigneeId: string | null;
    dueDate: Date | null;
    status: DdRequestStatus;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
    assignee: { id: string; name: string; email: string } | null;
    matter: { id: string; name: string };
  }) {
    return {
      ...this.toRequest(row),
      matter: row.matter,
    };
  }
}