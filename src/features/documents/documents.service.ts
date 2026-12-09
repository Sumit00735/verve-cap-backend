import { Injectable } from '@nestjs/common';
import {
  DdRequestStatus,
  DocumentReviewStatus,
  DocumentScanStatus,
  MatterRole,
  Prisma,
  UserRole,
} from '@prisma/client';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppConfigService } from '../../core/config/config.service';
import { AppException } from '../../core/errors/app.exception';
import { FolderGrantService } from '../../core/matter-access/folder-grant.service';
import { MatterPolicyService } from '../../core/matter-access/matter-policy.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import {
  assertAllowedUpload,
  mimeMatchesMagic,
} from '../../core/storage/file-allowlist';
import { S3ObjectStorageService } from '../../core/storage/s3-object-storage.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { NdaConsentService } from '../nda-consent/nda-consent.service';
import { WatermarkingService } from '../watermarking/watermarking.service';
import {
  requireMatterDownload,
  requireMatterManage,
  requireMatterUpload,
  requireMatterView,
} from './documents-access';
import type { CompleteUploadInput } from './dto/complete-upload.dto';
import type { CreateFolderInput } from './dto/create-folder.dto';
import type { InitUploadInput } from './dto/init-upload.dto';
import type { InitVersionUploadInput } from './dto/init-version-upload.dto';
import { buildStorageKey } from './storage-key';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: MatterPolicyService,
    private readonly folderGrants: FolderGrantService,
    private readonly storage: S3ObjectStorageService,
    private readonly config: AppConfigService,
    private readonly activity: ActivityLogService,
    private readonly nda: NdaConsentService,
    private readonly watermarks: WatermarkingService,
  ) {}

  async listFolders(actor: SessionUser, matterId: string) {
    await requireMatterView(this.policy, actor, matterId);
    await this.nda.assertProtectedContent(actor, matterId);
    const allowed = await this.visibleFolderIds(actor, matterId);
    if (allowed && allowed.size === 0) {
      return { items: [] };
    }
    const rows = await this.prisma.folder.findMany({
      where: {
        matterId,
        ...(allowed ? { id: { in: [...allowed] } } : {}),
      },
      orderBy: { name: 'asc' },
    });
    return { items: rows.map((row) => this.toFolder(row)) };
  }

  async createFolder(
    actor: SessionUser,
    matterId: string,
    input: CreateFolderInput,
  ) {
    await this.ensureMatterExists(matterId);
    await requireMatterManage(this.policy, actor, matterId);
    if (input.parentId) {
      await this.ensureFolderOnMatter(matterId, input.parentId);
    }
    const row = await this.prisma.folder.create({
      data: {
        matterId,
        name: input.name,
        parentId: input.parentId,
      },
    });
    return this.toFolder(row);
  }

  async listDocuments(
    actor: SessionUser,
    matterId: string,
    params: {
      limit: number;
      cursor?: string;
      folderId?: string;
      requestId?: string;
    },
  ) {
    await requireMatterView(this.policy, actor, matterId);
    await this.nda.assertProtectedContent(actor, matterId);
    const allowed = await this.visibleFolderIds(actor, matterId);
    if (allowed && params.folderId && !allowed.has(params.folderId)) {
      throw new AppException('not_found', 'Not found', 404);
    }
    if (allowed && allowed.size === 0) {
      return { items: [], nextCursor: null, total: 0 };
    }
    const where: Prisma.DocumentWhereInput = {
      matterId,
      ...(params.folderId ? { folderId: params.folderId } : {}),
      ...(params.requestId ? { requestId: params.requestId } : {}),
      ...(allowed && !params.folderId
        ? { folderId: { in: [...allowed] } }
        : {}),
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
          currentVersion: {
            select: {
              id: true,
              versionNo: true,
              mimeType: true,
              sizeBytes: true,
              scanStatus: true,
              createdAt: true,
            },
          },
        },
      }),
      this.prisma.document.count({ where }),
    ]);
    const hasMore = rows.length > params.limit;
    const items = hasMore ? rows.slice(0, params.limit) : rows;
    return {
      items: items.map((row) => this.toDocumentSummary(row)),
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
      total,
    };
  }

  async inbox(
    actor: SessionUser,
    params: { limit: number; cursor?: string; matterId?: string },
  ) {
    const scope: Prisma.DocumentWhereInput =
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

    const [rows, total] = await Promise.all([
      this.prisma.document.findMany({
        where: scope,
        take: params.limit + 1,
        orderBy: { updatedAt: 'desc' },
        ...(params.cursor
          ? { cursor: { id: params.cursor }, skip: 1 }
          : undefined),
        include: {
          matter: { select: { id: true, name: true } },
          currentVersion: {
            select: {
              id: true,
              versionNo: true,
              mimeType: true,
              sizeBytes: true,
              scanStatus: true,
              createdAt: true,
            },
          },
        },
      }),
      this.prisma.document.count({ where: scope }),
    ]);
    const hasMore = rows.length > params.limit;
    const items = hasMore ? rows.slice(0, params.limit) : rows;
    return {
      items: items.map((row) => ({
        ...this.toDocumentSummary(row),
        matter: row.matter,
      })),
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
      total,
    };
  }

  async getDocument(actor: SessionUser, matterId: string, documentId: string) {
    await requireMatterView(this.policy, actor, matterId);
    await this.nda.assertProtectedContent(actor, matterId);
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, matterId },
      include: {
        versions: {
          orderBy: { versionNo: 'desc' },
          select: {
            id: true,
            versionNo: true,
            mimeType: true,
            sizeBytes: true,
            scanStatus: true,
            sha256: true,
            createdAt: true,
            uploadedBy: { select: { id: true, name: true } },
          },
        },
        currentVersion: true,
      },
    });
    if (!doc) {
      throw new AppException('not_found', 'Not found', 404);
    }
    await this.assertFolderVisible(actor, matterId, doc.folderId);
    return this.toDocumentDetail(doc);
  }

  async initUpload(
    actor: SessionUser,
    matterId: string,
    input: InitUploadInput,
  ) {
    await this.ensureMatterExists(matterId);
    await requireMatterUpload(this.policy, actor, matterId);
    try {
      assertAllowedUpload(
        input.mimeType,
        input.fileName,
        input.sizeBytes,
        this.config.documentMaxBytes,
      );
    } catch (error) {
      const code = error instanceof Error ? error.message : 'invalid_file';
      throw new AppException('bad_request', code, 400);
    }
    if (input.folderId) {
      await this.ensureFolderOnMatter(matterId, input.folderId);
    }
    if (input.requestId) {
      await this.ensureRequestOnMatter(matterId, input.requestId);
    }

    const { document, version } = await this.prisma.$transaction(async (tx) => {
      const document = await tx.document.create({
        data: {
          matterId,
          title: input.title,
          folderId: input.folderId,
          requestId: input.requestId,
          docType: input.docType,
        },
      });
      const storageKey = buildStorageKey({
        matterId,
        documentId: document.id,
        versionNo: 1,
        fileName: input.fileName,
      });
      const version = await tx.documentVersion.create({
        data: {
          documentId: document.id,
          versionNo: 1,
          storageKey,
          sizeBytes: input.sizeBytes,
          mimeType: input.mimeType.trim().toLowerCase(),
          uploadedById: actor.id,
        },
      });
      return { document, version };
    });

    const signed = await this.storage.createUploadUrl(
      version.storageKey,
      version.mimeType,
      version.sizeBytes,
    );

    return {
      documentId: document.id,
      versionId: version.id,
      versionNo: version.versionNo,
      uploadUrl: signed.uploadUrl,
      expiresInSeconds: signed.expiresInSeconds,
    };
  }

  async initVersionUpload(
    actor: SessionUser,
    matterId: string,
    documentId: string,
    input: InitVersionUploadInput,
  ) {
    await requireMatterUpload(this.policy, actor, matterId);
    try {
      assertAllowedUpload(
        input.mimeType,
        input.fileName,
        input.sizeBytes,
        this.config.documentMaxBytes,
      );
    } catch (error) {
      const code = error instanceof Error ? error.message : 'invalid_file';
      throw new AppException('bad_request', code, 400);
    }

    const document = await this.prisma.document.findFirst({
      where: { id: documentId, matterId },
      include: { versions: { orderBy: { versionNo: 'desc' }, take: 1 } },
    });
    if (!document) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const nextVersionNo = (document.versions[0]?.versionNo ?? 0) + 1;
    const storageKey = buildStorageKey({
      matterId,
      documentId,
      versionNo: nextVersionNo,
      fileName: input.fileName,
    });

    const version = await this.prisma.documentVersion.create({
      data: {
        documentId,
        versionNo: nextVersionNo,
        storageKey,
        sizeBytes: input.sizeBytes,
        mimeType: input.mimeType.trim().toLowerCase(),
        uploadedById: actor.id,
      },
    });

    const signed = await this.storage.createUploadUrl(
      version.storageKey,
      version.mimeType,
      version.sizeBytes,
    );

    return {
      documentId,
      versionId: version.id,
      versionNo: version.versionNo,
      uploadUrl: signed.uploadUrl,
      expiresInSeconds: signed.expiresInSeconds,
    };
  }

  async completeUpload(
    actor: SessionUser,
    matterId: string,
    documentId: string,
    input: CompleteUploadInput,
  ) {
    await requireMatterUpload(this.policy, actor, matterId);
    const document = await this.prisma.document.findFirst({
      where: { id: documentId, matterId },
      select: { id: true, requestId: true },
    });
    if (!document) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const version = await this.prisma.documentVersion.findFirst({
      where: { id: input.versionId, documentId },
    });
    if (!version || version.scanStatus !== DocumentScanStatus.PENDING) {
      throw new AppException('not_found', 'Not found', 404);
    }

    let head;
    try {
      head = await this.storage.headObject(version.storageKey);
    } catch {
      throw new AppException('bad_request', 'upload_missing', 400);
    }
    if (head.sizeBytes !== version.sizeBytes) {
      throw new AppException('bad_request', 'size_mismatch', 400);
    }

    const magic = await this.storage.readObjectHead(version.storageKey, 16);
    if (!mimeMatchesMagic(version.mimeType, magic)) {
      await this.prisma.documentVersion.update({
        where: { id: version.id },
        data: { scanStatus: DocumentScanStatus.REJECTED },
      });
      throw new AppException('bad_request', 'file_rejected', 400);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.documentVersion.update({
        where: { id: version.id },
        data: {
          scanStatus: DocumentScanStatus.CLEAN,
          sha256: input.sha256?.toLowerCase(),
        },
      });
      await tx.document.update({
        where: { id: documentId },
        data: {
          currentVersionId: version.id,
          reviewStatus: DocumentReviewStatus.PENDING,
        },
      });
      if (document.requestId) {
        await tx.ddRequest.updateMany({
          where: {
            id: document.requestId,
            status: DdRequestStatus.PENDING,
          },
          data: { status: DdRequestStatus.SUBMITTED },
        });
      }
    });

    await this.activity.record({
      actorId: actor.id,
      action: 'document.uploaded',
      targetType: 'matter',
      targetId: matterId,
      detail: documentId,
    });

    return { ok: true as const, versionId: version.id };
  }

  async downloadUrl(
    actor: SessionUser,
    matterId: string,
    documentId: string,
    versionId?: string,
  ) {
    await requireMatterDownload(this.policy, actor, matterId);
    await this.nda.assertProtectedContent(actor, matterId);
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, matterId },
      include: { currentVersion: true },
    });
    if (!doc) {
      throw new AppException('not_found', 'Not found', 404);
    }
    await this.assertFolderVisible(actor, matterId, doc.folderId);
    const version = versionId
      ? await this.prisma.documentVersion.findFirst({
          where: { id: versionId, documentId },
        })
      : doc.currentVersion;
    if (!version || version.scanStatus !== DocumentScanStatus.CLEAN) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (
      membership?.matterRole === MatterRole.INVESTOR &&
      actor.role !== UserRole.ADMIN
    ) {
      if (doc.folderId) {
        const allowed = await this.folderGrants.canDownloadFolder(
          matterId,
          actor.id,
          doc.folderId,
        );
        if (!allowed) {
          throw new AppException('not_found', 'Not found', 404);
        }
      }
      const stamped = await this.watermarks.signedWatermarkedUrl({
        actor,
        storageKey: version.storageKey,
        mimeType: version.mimeType,
        versionId: version.id,
        kind: 'download',
      });
      return {
        downloadUrl: stamped.url,
        expiresInSeconds: stamped.expiresInSeconds,
        versionId: version.id,
        watermarked: true as const,
        mimeType: stamped.mimeType,
      };
    }

    const signed = await this.storage.createDownloadUrl(version.storageKey);
    return {
      downloadUrl: signed.downloadUrl,
      expiresInSeconds: signed.expiresInSeconds,
      versionId: version.id,
      watermarked: false as const,
      mimeType: version.mimeType,
    };
  }

  private async visibleFolderIds(
    actor: SessionUser,
    matterId: string,
  ): Promise<Set<string> | null> {
    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (this.folderGrants.seesAllFolders(actor, membership)) {
      return null;
    }
    return this.folderGrants.allowedFolderIds(matterId, actor.id);
  }

  private async assertFolderVisible(
    actor: SessionUser,
    matterId: string,
    folderId: string | null,
  ): Promise<void> {
    const allowed = await this.visibleFolderIds(actor, matterId);
    if (!allowed) {
      return;
    }
    if (!folderId || !allowed.has(folderId)) {
      throw new AppException('not_found', 'Not found', 404);
    }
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

  private async ensureFolderOnMatter(
    matterId: string,
    folderId: string,
  ): Promise<void> {
    const folder = await this.prisma.folder.findFirst({
      where: { id: folderId, matterId },
    });
    if (!folder) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }

  private async ensureRequestOnMatter(
    matterId: string,
    requestId: string,
  ): Promise<void> {
    const request = await this.prisma.ddRequest.findFirst({
      where: { id: requestId, matterId },
    });
    if (!request) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }

  private toFolder(row: {
    id: string;
    matterId: string;
    parentId: string | null;
    name: string;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: row.id,
      matterId: row.matterId,
      parentId: row.parentId,
      name: row.name,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toDocumentSummary(row: {
    id: string;
    matterId: string;
    title: string;
    docType: string | null;
    reviewStatus: string;
    folderId: string | null;
    requestId: string | null;
    updatedAt: Date;
    currentVersion: {
      id: string;
      versionNo: number;
      mimeType: string;
      sizeBytes: number;
      scanStatus: string;
      createdAt: Date;
    } | null;
  }) {
    return {
      id: row.id,
      matterId: row.matterId,
      title: row.title,
      docType: row.docType,
      reviewStatus: row.reviewStatus,
      folderId: row.folderId,
      requestId: row.requestId,
      updatedAt: row.updatedAt.toISOString(),
      currentVersion: row.currentVersion
        ? {
            id: row.currentVersion.id,
            versionNo: row.currentVersion.versionNo,
            mimeType: row.currentVersion.mimeType,
            sizeBytes: row.currentVersion.sizeBytes,
            scanStatus: row.currentVersion.scanStatus,
            createdAt: row.currentVersion.createdAt.toISOString(),
          }
        : null,
    };
  }

  private toDocumentDetail(row: {
    id: string;
    matterId: string;
    title: string;
    docType: string | null;
    reviewStatus: string;
    folderId: string | null;
    requestId: string | null;
    createdAt: Date;
    updatedAt: Date;
    versions: {
      id: string;
      versionNo: number;
      mimeType: string;
      sizeBytes: number;
      scanStatus: string;
      sha256: string | null;
      createdAt: Date;
      uploadedBy: { id: string; name: string };
    }[];
    currentVersion: { id: string } | null;
  }) {
    return {
      ...this.toDocumentSummary(row),
      createdAt: row.createdAt.toISOString(),
      versions: row.versions.map((version) => ({
        id: version.id,
        versionNo: version.versionNo,
        mimeType: version.mimeType,
        sizeBytes: version.sizeBytes,
        scanStatus: version.scanStatus,
        sha256: version.sha256,
        createdAt: version.createdAt.toISOString(),
        uploadedBy: version.uploadedBy,
        isCurrent: row.currentVersion?.id === version.id,
      })),
    };
  }
}