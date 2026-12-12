import { Injectable } from '@nestjs/common';
import { UserRole, UserStatus } from '@prisma/client';
import { AppConfigService } from '../../core/config/config.service';
import { PrismaService } from '../../core/prisma/prisma.service';

const TREND_DAYS = 14;

function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function fillDailyCounts(rows: { createdAt: Date }[], days: number): { date: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = utcDayKey(row.createdAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const series: { date: string; count: number }[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    day.setUTCDate(day.getUTCDate() - offset);
    const key = utcDayKey(day);
    series.push({ date: key, count: counts.get(key) ?? 0 });
  }
  return series;
}

@Injectable()
export class AdminDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async summary() {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (TREND_DAYS - 1));

    const [
      totalUsers,
      pendingUsers,
      activeUsers,
      adminUsers,
      totalCompanies,
      statusGroups,
      categoryGroups,
      recentUsers,
      recentCompanies,
      recentActivity,
      totalMatters,
      activeMatters,
      openRequests,
      pendingReviews,
      pendingInvites,
      matterStatusGroups,
      recentMatters,
      probeConnection,
      externalRecordCount,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: UserStatus.PENDING } }),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { role: UserRole.ADMIN } }),
      this.prisma.company.count(),
      this.prisma.user.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.user.groupBy({
        by: ['category'],
        _count: { _all: true },
      }),
      this.prisma.user.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true },
      }),
      this.prisma.company.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true },
      }),
      this.prisma.activityLog.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { name: true, email: true } },
        },
      }),
      this.prisma.matter.count(),
      this.prisma.matter.count({
        where: { status: { in: ['ACTIVE', 'UNDER_REVIEW'] } },
      }),
      this.prisma.ddRequest.count({
        where: {
          status: {
            in: ['PENDING', 'SUBMITTED', 'CLARIFICATION_REQUIRED'],
          },
        },
      }),
      this.prisma.document.count({
        where: { reviewStatus: { in: ['PENDING', 'IN_REVIEW'] } },
      }),
      this.prisma.matterInvitation.count({
        where: { status: 'SENT' },
      }),
      this.prisma.matter.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.matter.findMany({
        take: 8,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          name: true,
          status: true,
          updatedAt: true,
          company: { select: { id: true, name: true } },
          owner: { select: { id: true, name: true } },
        },
      }),
      this.prisma.apiConnection.findUnique({
        where: { sourceKey: 'PROBE42' },
        select: {
          status: true,
          lastSyncAt: true,
          lastError: true,
        },
      }),
      this.prisma.externalRecord.count(),
    ]);

    return {
      totalUsers,
      pendingUsers,
      activeUsers,
      adminUsers,
      totalCompanies,
      totalMatters,
      activeMatters,
      openRequests,
      pendingReviews,
      pendingInvites,
      usersByStatus: statusGroups.map((row) => ({
        status: row.status,
        count: row._count._all,
      })),
      usersByCategory: categoryGroups.map((row) => ({
        category: row.category,
        count: row._count._all,
      })),
      registrationsByDay: fillDailyCounts(recentUsers, TREND_DAYS),
      companiesByDay: fillDailyCounts(recentCompanies, TREND_DAYS),
      recentActivity: recentActivity.map((row) => ({
        id: row.id,
        action: row.action,
        detail: row.detail,
        createdAt: row.createdAt.toISOString(),
        actorName: row.actor?.name ?? row.actor?.email ?? 'System',
      })),
      mattersByStatus: matterStatusGroups.map((row) => ({
        status: row.status,
        count: row._count._all,
      })),
      recentMatters: recentMatters.map((row) => ({
        id: row.id,
        name: row.name,
        status: row.status,
        company: row.company,
        ownerName: row.owner.name,
        updatedAt: row.updatedAt.toISOString(),
      })),
      apiSync: {
        sourceKey: 'PROBE42',
        status: this.config.probeConfigured
          ? (probeConnection?.status ?? 'DISABLED')
          : 'DISABLED',
        lastSyncAt: this.config.probeConfigured
          ? (probeConnection?.lastSyncAt?.toISOString() ?? null)
          : null,
        lastError: this.config.probeConfigured
          ? (probeConnection?.lastError ?? null)
          : 'API key not configured',
        recordCount: externalRecordCount,
      },
    };
  }
}
