import { Injectable } from '@nestjs/common';
import { MatterRole, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { MatterMembership, PlatformActor } from './matter-access.types';

@Injectable()
export class FolderGrantService {
  constructor(private readonly prisma: PrismaService) {}

  seesAllFolders(actor: PlatformActor, membership: MatterMembership | null): boolean {
    if (actor.role === UserRole.ADMIN) {
      return true;
    }
    if (!membership || membership.revokedAt) {
      return false;
    }
    return membership.matterRole !== MatterRole.INVESTOR;
  }

  async allowedFolderIds(
    matterId: string,
    userId: string,
  ): Promise<Set<string>> {
    const grants = await this.prisma.folderPermission.findMany({
      where: {
        userId,
        canView: true,
        folder: { matterId },
      },
      select: { folderId: true },
    });
    const granted = new Set(grants.map((row) => row.folderId));
    if (granted.size === 0) {
      return granted;
    }
    const folders = await this.prisma.folder.findMany({
      where: { matterId },
      select: { id: true, parentId: true },
    });
    const byId = new Map(folders.map((folder) => [folder.id, folder]));
    const visible = new Set(granted);
    for (const folderId of granted) {
      let current = byId.get(folderId);
      while (current?.parentId) {
        visible.add(current.parentId);
        current = byId.get(current.parentId);
      }
    }
    return visible;
  }

  async canDownloadFolder(
    matterId: string,
    userId: string,
    folderId: string,
  ): Promise<boolean> {
    const grant = await this.prisma.folderPermission.findUnique({
      where: { folderId_userId: { folderId, userId } },
    });
    if (grant?.canDownload) {
      return true;
    }
    const folders = await this.prisma.folder.findMany({
      where: { matterId },
      select: { id: true, parentId: true },
    });
    const byId = new Map(folders.map((folder) => [folder.id, folder.parentId]));
    let current: string | null = folderId;
    while (current) {
      const row = await this.prisma.folderPermission.findUnique({
        where: { folderId_userId: { folderId: current, userId } },
      });
      if (row?.canDownload) {
        return true;
      }
      current = byId.get(current) ?? null;
    }
    return false;
  }
}
