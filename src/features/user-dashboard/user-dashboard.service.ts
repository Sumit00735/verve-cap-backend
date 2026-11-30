import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';

@Injectable()
export class UserDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const [companyCount, recent] = await Promise.all([
      this.prisma.company.count(),
      this.prisma.company.findMany({
        take: 5,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          name: true,
          cin: true,
          isin: true,
          symbol: true,
          updatedAt: true,
        },
      }),
    ]);

    return {
      companyCount,
      recentCompanies: recent.map((row) => ({
        id: row.id,
        name: row.name,
        cin: row.cin,
        isin: row.isin,
        symbol: row.symbol,
        updatedAt: row.updatedAt.toISOString(),
      })),
      marketDataConnected: false,
    };
  }
}