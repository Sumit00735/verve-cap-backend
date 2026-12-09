import { Injectable } from '@nestjs/common';
import { DocumentScanStatus, MatterRole, UserRole } from '@prisma/client';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import { FolderGrantService } from '../../core/matter-access/folder-grant.service';
import { MatterPolicyService } from '../../core/matter-access/matter-policy.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { S3ObjectStorageService } from '../../core/storage/s3-object-storage.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { DocumentsService } from '../documents/documents.service';
import { NdaConsentService } from '../nda-consent/nda-consent.service';
import { WatermarkingService } from '../watermarking/watermarking.service';
import type { SetFolderGrantsInput } from './dto/folder-grants.dto';

@Injectable()
export class DealRoomService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: MatterPolicyService,
    private readonly folderGrants: FolderGrantService,
    private readonly nda: NdaConsentService,
    private readonly documents: DocumentsService,
    private readonly activityLog: ActivityLogService,
    private readonly watermarks: WatermarkingService,
    private readonly storage: S3ObjectStorageService,
  ) {}

  async listRooms(actor: SessionUser) {
    const where =
      actor.role === UserRole.ADMIN
        ? {}
        : {
            members: { some: { userId: actor.id, revokedAt: null } },
          };
    const rows = await this.prisma.matter.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: { company: { select: { id: true, name: true } } },
    });
    const items = [];
    for (const row of rows) {
      const membership = await this.policy.loadMembership(row.id, actor.id);
      if (!this.policy.can(actor, 'view', { matterId: row.id, membership })) {
        continue;
      }
      let ndaRequired = false;
      if (membership?.matterRole === MatterRole.INVESTOR) {
        try {
          await this.nda.assertProtectedContent(actor, row.id);
        } catch (error) {
          if (error instanceof AppException && error.code === 'nda_required') {
            ndaRequired = true;
          } else {
            throw error;
          }
        }
      }
      items.push({
        id: row.id,
        name: row.name,
        status: row.status,
        company: row.company,
        matterRole: membership?.matterRole ?? null,
        ndaRequired,
      });
    }
    return { items };
  }

  async overview(actor: SessionUser, matterId: string) {
    await this.requireView(actor, matterId);
    await this.nda.assertProtectedContent(actor, matterId);
    const matter = await this.prisma.matter.findUnique({
      where: { id: matterId },
      include: { company: { select: { id: true, name: true } } },
    });
    if (!matter) {
      throw new AppException('not_found', 'Not found', 404);
    }
    const membership = await this.policy.loadMembership(matterId, actor.id);
    return {
      id: matter.id,
      name: matter.name,
      status: matter.status,
      company: matter.company,
      matterRole: membership?.matterRole ?? (actor.role === UserRole.ADMIN ? 'ADMIN' : null),
      canManage: this.policy.can(actor, 'manage', { matterId, membership }),
    };
  }

  listFolders(actor: SessionUser, matterId: string) {
    return this.documents.listFolders(actor, matterId);
  }

  async listDocuments(
    actor: SessionUser,
    matterId: string,
    params: { limit: number; cursor?: string; folderId?: string },
  ) {
    const data = await this.documents.listDocuments(actor, matterId, params);
    const membership = await this.policy.loadMembership(matterId, actor.id);
    const investor =
      membership?.matterRole === MatterRole.INVESTOR &&
      actor.role !== UserRole.ADMIN;
    const downloadByFolder = new Map<string, boolean>();
    const items = [];
    for (const item of data.items) {
      const previewSupported = this.watermarks.canStamp(
        item.currentVersion?.mimeType ?? '',
      );
      let canDownload = true;
      if (investor) {
        if (!item.folderId) {
          canDownload = false;
        } else if (downloadByFolder.has(item.folderId)) {
          canDownload = downloadByFolder.get(item.folderId) ?? false;
        } else {
          canDownload = await this.folderGrants.canDownloadFolder(
            matterId,
            actor.id,
            item.folderId,
          );
          downloadByFolder.set(item.folderId, canDownload);
        }
      }
      items.push({
        ...item,
        previewSupported,
        canDownload,
        watermarkedForViewer: Boolean(investor),
      });
    }
    return { ...data, items };
  }

  async previewUrl(
    actor: SessionUser,
    matterId: string,
    documentId: string,
  ) {
    const version = await this.loadCleanVersion(actor, matterId, documentId);
    const membership = await this.policy.loadMembership(matterId, actor.id);
    const investor =
      membership?.matterRole === MatterRole.INVESTOR &&
      actor.role !== UserRole.ADMIN;
    if (investor) {
      const stamped = await this.watermarks.signedWatermarkedUrl({
        actor,
        storageKey: version.storageKey,
        mimeType: version.mimeType,
        versionId: version.id,
        kind: 'preview',
      });
      return {
        previewUrl: stamped.url,
        expiresInSeconds: stamped.expiresInSeconds,
        versionId: version.id,
        watermarked: true as const,
        mimeType: stamped.mimeType,
      };
    }
    const signed = await this.storage.createDownloadUrl(version.storageKey);
    return {
      previewUrl: signed.downloadUrl,
      expiresInSeconds: signed.expiresInSeconds,
      versionId: version.id,
      watermarked: false as const,
      mimeType: version.mimeType,
    };
  }

  async downloadUrl(
    actor: SessionUser,
    matterId: string,
    documentId: string,
  ) {
    await this.requireView(actor, matterId);
    await this.nda.assertProtectedContent(actor, matterId);
    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (
      !this.folderGrants.seesAllFolders(actor, membership) &&
      !this.policy.can(actor, 'download', { matterId, membership })
    ) {
      throw new AppException('not_found', 'Not found', 404);
    }
    const signed = await this.documents.downloadUrl(actor, matterId, documentId);
    await this.activityLog.record({
      actorId: actor.id,
      action: 'deal_room.download',
      targetType: 'matter',
      targetId: matterId,
      detail: documentId,
    });
    return signed;
  }

  async listGrants(actor: SessionUser, matterId: string) {
    await this.requireManage(actor, matterId);
    const members = await this.prisma.matterMember.findMany({
      where: {
        matterId,
        revokedAt: null,
        matterRole: MatterRole.INVESTOR,
      },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    const grants = await this.prisma.folderPermission.findMany({
      where: { folder: { matterId } },
      select: { userId: true, folderId: true },
    });
    const byUser = new Map<string, string[]>();
    for (const grant of grants) {
      const current = byUser.get(grant.userId) ?? [];
      current.push(grant.folderId);
      byUser.set(grant.userId, current);
    }
    return {
      items: members.map((member) => ({
        userId: member.user.id,
        name: member.user.name,
        email: member.user.email,
        folderIds: byUser.get(member.user.id) ?? [],
      })),
    };
  }

  async setGrants(
    actor: SessionUser,
    matterId: string,
    input: SetFolderGrantsInput,
  ) {
    await this.requireManage(actor, matterId);
    const member = await this.prisma.matterMember.findUnique({
      where: { matterId_userId: { matterId, userId: input.userId } },
    });
    if (!member || member.revokedAt) {
      throw new AppException('not_found', 'Not found', 404);
    }
    const folders = await this.prisma.folder.findMany({
      where: { matterId, id: { in: input.folderIds } },
      select: { id: true },
    });
    if (folders.length !== input.folderIds.length) {
      throw new AppException('not_found', 'Not found', 404);
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.folderPermission.deleteMany({
        where: { userId: input.userId, folder: { matterId } },
      });
      if (folders.length > 0) {
        await tx.folderPermission.createMany({
          data: folders.map((folder) => ({
            folderId: folder.id,
            userId: input.userId,
            canView: true,
            canDownload: true,
          })),
        });
      }
    });
    await this.activityLog.record({
      actorId: actor.id,
      action: 'deal_room.grants_updated',
      targetType: 'matter',
      targetId: matterId,
      detail: input.userId,
    });
    return { ok: true as const };
  }

  async activity(actor: SessionUser, matterId: string) {
    await this.requireManage(actor, matterId);
    const rows = await this.prisma.activityLog.findMany({
      where: { targetType: 'matter', targetId: matterId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { actor: { select: { id: true, name: true, email: true } } },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        action: row.action,
        detail: row.detail,
        createdAt: row.createdAt.toISOString(),
        actor: row.actor,
      })),
    };
  }

  private async loadCleanVersion(
    actor: SessionUser,
    matterId: string,
    documentId: string,
  ) {
    await this.requireView(actor, matterId);
    await this.nda.assertProtectedContent(actor, matterId);
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, matterId },
      include: { currentVersion: true },
    });
    if (!doc?.currentVersion) {
      throw new AppException('not_found', 'Not found', 404);
    }
    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (!this.folderGrants.seesAllFolders(actor, membership)) {
      const allowed = await this.folderGrants.allowedFolderIds(matterId, actor.id);
      if (!doc.folderId || !allowed.has(doc.folderId)) {
        throw new AppException('not_found', 'Not found', 404);
      }
    }
    if (doc.currentVersion.scanStatus !== DocumentScanStatus.CLEAN) {
      throw new AppException('not_found', 'Not found', 404);
    }
    return doc.currentVersion;
  }

  private async requireView(actor: SessionUser, matterId: string) {
    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (!this.policy.can(actor, 'view', { matterId, membership })) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }

  private async requireManage(actor: SessionUser, matterId: string) {
    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (!this.policy.can(actor, 'manage', { matterId, membership })) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }
}
