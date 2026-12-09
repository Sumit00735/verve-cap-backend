import { Injectable } from '@nestjs/common';
import { MatterRole, UserRole } from '@prisma/client';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import { FolderGrantService } from '../../core/matter-access/folder-grant.service';
import { MatterPolicyService } from '../../core/matter-access/matter-policy.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { DocumentsService } from '../documents/documents.service';
import { NdaConsentService } from '../nda-consent/nda-consent.service';
import type { SetFolderGrantsInput } from './dto/folder-grants.dto';

@Injectable()
export class DealRoomService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: MatterPolicyService,
    private readonly folderGrants: FolderGrantService,
    private readonly nda: NdaConsentService,
    private readonly documents: DocumentsService,
    private readonly activity: ActivityLogService,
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

  listDocuments(
    actor: SessionUser,
    matterId: string,
    params: { limit: number; cursor?: string; folderId?: string },
  ) {
    return this.documents.listDocuments(actor, matterId, params);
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
    await this.activity.record({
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
    await this.activity.record({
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
