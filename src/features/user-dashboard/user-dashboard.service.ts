import { Injectable } from '@nestjs/common';
import {
  DdRequestStatus,
  DocumentReviewStatus,
  InvitationStatus,
  MatterRole,
  UserRole,
} from '@prisma/client';
import type { SessionUser } from '../../core/auth/auth.types';
import { PrismaService } from '../../core/prisma/prisma.service';
import {
  navKeysForPanel,
  resolveWorkspacePanel,
} from './workspace-panel';

@Injectable()
export class UserDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async workspace(actor: SessionUser) {
    const memberships = await this.prisma.matterMember.findMany({
      where: { userId: actor.id, revokedAt: null },
      select: { matterRole: true, matterId: true },
    });
    const matterRoles = [
      ...new Set(memberships.map((row) => row.matterRole)),
    ];
    const panel = resolveWorkspacePanel(actor.role, matterRoles);
    return {
      panel,
      platformRole: actor.role,
      matterRoles,
      matterCount: memberships.length,
      navKeys: navKeysForPanel(panel),
    };
  }

  async overview(actor: SessionUser) {
    const workspace = await this.workspace(actor);
    const matterIds = (
      await this.prisma.matterMember.findMany({
        where: { userId: actor.id, revokedAt: null },
        select: { matterId: true },
      })
    ).map((row) => row.matterId);

    const adminScope = actor.role === UserRole.ADMIN;
    const matterFilter = adminScope
      ? {}
      : matterIds.length > 0
        ? { id: { in: matterIds } }
        : { id: { in: [] } };
    const requestFilter = adminScope
      ? {}
      : matterIds.length > 0
        ? { matterId: { in: matterIds } }
        : { matterId: { in: [] } };
    const documentFilter = requestFilter;

    const [
      companyCount,
      matterCount,
      activeMatters,
      openRequests,
      pendingReviews,
      documentCount,
      pendingInvites,
      ndaAccepted,
      investorMatterCount,
      recentMatters,
      recentRequests,
      recentCompanies,
    ] = await Promise.all([
      adminScope
        ? this.prisma.company.count()
        : this.prisma.company.count({
            where: {
              OR: [
                { createdById: actor.id },
                { matters: { some: { members: { some: { userId: actor.id, revokedAt: null } } } } },
              ],
            },
          }),
      this.prisma.matter.count({ where: matterFilter }),
      this.prisma.matter.count({
        where: { ...matterFilter, status: { in: ['ACTIVE', 'UNDER_REVIEW'] } },
      }),
      this.prisma.ddRequest.count({
        where: {
          ...requestFilter,
          status: {
            in: [
              DdRequestStatus.PENDING,
              DdRequestStatus.SUBMITTED,
              DdRequestStatus.CLARIFICATION_REQUIRED,
            ],
          },
        },
      }),
      this.prisma.document.count({
        where: {
          ...documentFilter,
          reviewStatus: {
            in: [DocumentReviewStatus.PENDING, DocumentReviewStatus.IN_REVIEW],
          },
        },
      }),
      this.prisma.document.count({ where: documentFilter }),
      this.prisma.matterInvitation.count({
        where: {
          ...requestFilter,
          status: InvitationStatus.SENT,
        },
      }),
      this.prisma.ndaAcceptance.count({
        where: { userId: actor.id },
      }),
      this.prisma.matterMember.count({
        where: {
          userId: actor.id,
          revokedAt: null,
          matterRole: MatterRole.INVESTOR,
        },
      }),
      this.prisma.matter.findMany({
        where: matterFilter,
        orderBy: { updatedAt: 'desc' },
        take: 8,
        select: {
          id: true,
          name: true,
          status: true,
          updatedAt: true,
          company: { select: { id: true, name: true } },
          members: {
            where: { userId: actor.id, revokedAt: null },
            select: { matterRole: true },
            take: 1,
          },
        },
      }),
      this.prisma.ddRequest.findMany({
        where: requestFilter,
        orderBy: { updatedAt: 'desc' },
        take: 8,
        select: {
          id: true,
          title: true,
          status: true,
          updatedAt: true,
          matter: { select: { id: true, name: true } },
        },
      }),
      this.prisma.company.findMany({
        take: 5,
        orderBy: { updatedAt: 'desc' },
        where: adminScope
          ? undefined
          : {
              OR: [
                { createdById: actor.id },
                {
                  matters: {
                    some: {
                      members: { some: { userId: actor.id, revokedAt: null } },
                    },
                  },
                },
              ],
            },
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

    const ndaRequired = Math.max(0, investorMatterCount - ndaAccepted);

    return {
      ...workspace,
      stats: {
        companyCount,
        matterCount,
        activeMatters,
        openRequests,
        pendingReviews,
        documentCount,
        pendingInvites,
        ndaRequired,
        dealRooms: matterCount,
      },
      recentMatters: recentMatters.map((row) => ({
        id: row.id,
        name: row.name,
        status: row.status,
        company: row.company,
        matterRole: row.members[0]?.matterRole ?? null,
        updatedAt: row.updatedAt.toISOString(),
      })),
      recentRequests: recentRequests.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        matterId: row.matter.id,
        matterName: row.matter.name,
        updatedAt: row.updatedAt.toISOString(),
      })),
      recentCompanies: recentCompanies.map((row) => ({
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
