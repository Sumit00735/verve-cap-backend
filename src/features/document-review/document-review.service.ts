import { Injectable } from '@nestjs/common';
import {
  DdRequestStatus,
  DocumentReviewDecision,
  DocumentReviewStatus,
  DocumentScanStatus,
  Prisma,
  UserRole,
} from '@prisma/client';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import { MatterPolicyService } from '../../core/matter-access/matter-policy.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { permissionsByMatterRole } from '../../core/matter-access/matter-role-permissions';
import { ActivityLogService } from '../activity-log/activity-log.service';
import {
  requireMatterReview,
  requireMatterView,
} from './document-review-access';
import type { CreateDocumentReviewInput } from './dto/create-document-review.dto';

@Injectable()
export class DocumentReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: MatterPolicyService,
    private readonly activity: ActivityLogService,
  ) {}

  async reviewQueue(
    actor: SessionUser,
    params: { limit: number; cursor?: string; matterId?: string },
  ) {
    const reviewableMatterIds = await this.resolveReviewableMatterIds(actor);
    if (reviewableMatterIds.length === 0 && actor.role !== UserRole.ADMIN) {
      return { items: [], nextCursor: null, total: 0 };
    }

    let matterIds: string[] | undefined;
    if (params.matterId) {
      if (
        actor.role !== UserRole.ADMIN &&
        !reviewableMatterIds.includes(params.matterId)
      ) {
        return { items: [], nextCursor: null, total: 0 };
      }
      matterIds = [params.matterId];
    } else if (actor.role === UserRole.ADMIN) {
      matterIds = undefined;
    } else {
      matterIds = reviewableMatterIds;
    }

    const where: Prisma.DocumentWhereInput = {
      ...(matterIds ? { matterId: { in: matterIds } } : {}),
      reviewStatus: {
        in: [DocumentReviewStatus.PENDING, DocumentReviewStatus.IN_REVIEW],
      },
      currentVersion: {
        scanStatus: DocumentScanStatus.CLEAN,
      },
    };

    const [rows, total] = await Promise.all([
      this.prisma.document.findMany({
        where,
        take: params.limit + 1,
        orderBy: { updatedAt: 'desc' },
        ...(params.cursor
          ? { cursor: { id: params.cursor }, skip: 1 }
          : undefined),
        include: {
          matter: { select: { id: true, name: true } },
          request: { select: { id: true, title: true, status: true } },
          currentVersion: {
            select: {
              id: true,
              versionNo: true,
              mimeType: true,
            },
          },
        },
      }),
      this.prisma.document.count({ where }),
    ]);

    const hasMore = rows.length > params.limit;
    const items = hasMore ? rows.slice(0, params.limit) : rows;

    return {
      items: items.map((row) => ({
        id: row.id,
        matterId: row.matterId,
        title: row.title,
        reviewStatus: row.reviewStatus,
        matter: row.matter,
        request: row.request,
        currentVersion: row.currentVersion,
        updatedAt: row.updatedAt.toISOString(),
      })),
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
      total,
    };
  }

  async listReviews(
    actor: SessionUser,
    matterId: string,
    documentId: string,
  ) {
    await requireMatterView(this.policy, actor, matterId);
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, matterId },
      select: { id: true },
    });
    if (!doc) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const rows = await this.prisma.documentReview.findMany({
      where: { documentId },
      orderBy: { decidedAt: 'desc' },
      include: {
        reviewer: { select: { id: true, name: true } },
        version: { select: { id: true, versionNo: true } },
      },
    });

    return {
      items: rows.map((row) => ({
        id: row.id,
        decision: row.decision,
        comment: row.comment,
        decidedAt: row.decidedAt.toISOString(),
        reviewer: row.reviewer,
        version: row.version,
      })),
    };
  }

  async createReview(
    actor: SessionUser,
    matterId: string,
    documentId: string,
    input: CreateDocumentReviewInput,
  ) {
    await requireMatterReview(this.policy, actor, matterId);

    const document = await this.prisma.document.findFirst({
      where: { id: documentId, matterId },
      select: { id: true, requestId: true, reviewStatus: true },
    });
    if (!document) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const version = await this.prisma.documentVersion.findFirst({
      where: { id: input.versionId, documentId },
    });
    if (!version || version.scanStatus !== DocumentScanStatus.CLEAN) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const nextDocStatus = this.mapDecisionToDocumentStatus(input.decision);

    const review = await this.prisma.$transaction(async (tx) => {
      const created = await tx.documentReview.create({
        data: {
          documentId,
          versionId: input.versionId,
          reviewerId: actor.id,
          decision: input.decision,
          comment: input.comment,
        },
        include: {
          reviewer: { select: { id: true, name: true } },
          version: { select: { id: true, versionNo: true } },
        },
      });

      await tx.document.update({
        where: { id: documentId },
        data: { reviewStatus: nextDocStatus },
      });

      if (document.requestId) {
        const requestStatus = this.mapDecisionToRequestStatus(input.decision);
        if (requestStatus) {
          await tx.ddRequest.updateMany({
            where: {
              id: document.requestId,
              status: {
                in: [
                  DdRequestStatus.SUBMITTED,
                  DdRequestStatus.CLARIFICATION_REQUIRED,
                  DdRequestStatus.APPROVED,
                ],
              },
            },
            data: { status: requestStatus },
          });
        }
      }

      return created;
    });

    await this.activity.record({
      actorId: actor.id,
      action: 'document.reviewed',
      targetType: 'matter',
      targetId: matterId,
      detail: `${documentId}:${input.decision}`,
    });

    return {
      id: review.id,
      decision: review.decision,
      comment: review.comment,
      decidedAt: review.decidedAt.toISOString(),
      reviewer: review.reviewer,
      version: review.version,
      documentReviewStatus: nextDocStatus,
    };
  }

  private mapDecisionToDocumentStatus(
    decision: DocumentReviewDecision,
  ): DocumentReviewStatus {
    switch (decision) {
      case DocumentReviewDecision.APPROVED:
        return DocumentReviewStatus.APPROVED;
      case DocumentReviewDecision.REJECTED:
        return DocumentReviewStatus.REJECTED;
      case DocumentReviewDecision.CLARIFICATION_REQUIRED:
        return DocumentReviewStatus.IN_REVIEW;
      default:
        return DocumentReviewStatus.IN_REVIEW;
    }
  }

  private mapDecisionToRequestStatus(
    decision: DocumentReviewDecision,
  ): DdRequestStatus | null {
    switch (decision) {
      case DocumentReviewDecision.APPROVED:
        return DdRequestStatus.APPROVED;
      case DocumentReviewDecision.CLARIFICATION_REQUIRED:
        return DdRequestStatus.CLARIFICATION_REQUIRED;
      case DocumentReviewDecision.REJECTED:
        return DdRequestStatus.CLARIFICATION_REQUIRED;
      default:
        return null;
    }
  }

  private async resolveReviewableMatterIds(actor: SessionUser): Promise<string[]> {
    if (actor.role === UserRole.ADMIN) {
      return [];
    }
    const memberships = await this.prisma.matterMember.findMany({
      where: { userId: actor.id, revokedAt: null },
      select: { matterId: true, matterRole: true },
    });
    return memberships
      .filter((row) => {
        const permissions = permissionsByMatterRole[row.matterRole];
        return permissions.has('review') || permissions.has('approve');
      })
      .map((row) => row.matterId);
  }
}