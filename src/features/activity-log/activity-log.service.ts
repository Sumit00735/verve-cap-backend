import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import {
  categoryForAction,
  categoryWhere,
  severityForLog,
  severityWhere,
  type ActivityEventCategory,
  type ActivityEventSeverity,
} from './activity-event-taxonomy';

@Injectable()
export class ActivityLogService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: {
    actorId?: string;
    action: string;
    targetType: string;
    targetId?: string;
    detail?: string;
  }): Promise<void> {
    await this.prisma.activityLog.create({
      data: {
        actorId: input.actorId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        detail: input.detail,
      },
    });
  }

  async list(params: {
    limit: number;
    cursor?: string;
    action?: string;
    q?: string;
    category?: ActivityEventCategory;
    severity?: ActivityEventSeverity;
  }): Promise<{
    items: {
      id: string;
      action: string;
      category: ActivityEventCategory;
      severity: ActivityEventSeverity;
      targetType: string;
      targetId: string | null;
      detail: string | null;
      createdAt: Date;
      actor: { id: string; email: string; name: string } | null;
    }[];
    nextCursor: string | null;
    total: number;
  }> {
    const and: Prisma.ActivityLogWhereInput[] = [];

    if (params.action) {
      and.push({ action: params.action });
    }
    if (params.category && params.category !== 'all') {
      const categoryFilter = categoryWhere(params.category);
      if (categoryFilter) {
        and.push(categoryFilter);
      }
    }
    if (params.severity) {
      and.push(severityWhere(params.severity));
    }
    if (params.q?.trim()) {
      const term = params.q.trim();
      and.push({
        OR: [
          { action: { contains: term, mode: 'insensitive' } },
          { detail: { contains: term, mode: 'insensitive' } },
          { targetId: { contains: term, mode: 'insensitive' } },
          { targetType: { contains: term, mode: 'insensitive' } },
          {
            actor: {
              is: {
                OR: [
                  { email: { contains: term, mode: 'insensitive' } },
                  { name: { contains: term, mode: 'insensitive' } },
                ],
              },
            },
          },
        ],
      });
    }

    const where: Prisma.ActivityLogWhereInput =
      and.length > 0 ? { AND: and } : {};

    const [rows, total] = await Promise.all([
      this.prisma.activityLog.findMany({
        where,
        take: params.limit + 1,
        orderBy: { createdAt: 'desc' },
        ...(params.cursor
          ? { cursor: { id: params.cursor }, skip: 1 }
          : undefined),
        include: {
          actor: { select: { id: true, email: true, name: true } },
        },
      }),
      this.prisma.activityLog.count({ where }),
    ]);

    const hasMore = rows.length > params.limit;
    const items = hasMore ? rows.slice(0, params.limit) : rows;

    return {
      items: items.map((row) => ({
        id: row.id,
        action: row.action,
        category: categoryForAction(row.action),
        severity: severityForLog(row.action, row.detail),
        targetType: row.targetType,
        targetId: row.targetId,
        detail: row.detail,
        createdAt: row.createdAt,
        actor: row.actor,
      })),
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
      total,
    };
  }
}
