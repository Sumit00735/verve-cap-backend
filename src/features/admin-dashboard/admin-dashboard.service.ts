import { Injectable } from '@nestjs/common';
import { UserRole, UserStatus } from '@prisma/client';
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
  constructor(private readonly prisma: PrismaService) {}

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
    ]);

    return {
      totalUsers,
      pendingUsers,
      activeUsers,
      adminUsers,
      totalCompanies,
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
    };
  }
}
