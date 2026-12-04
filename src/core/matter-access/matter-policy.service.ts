import { Injectable } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  MatterAccessContext,
  MatterAction,
  MatterMembership,
  PlatformActor,
} from './matter-access.types';
import { permissionsByMatterRole } from './matter-role-permissions';

@Injectable()
export class MatterPolicyService {
  constructor(private readonly prisma: PrismaService) {}

  can(
    actor: PlatformActor,
    action: MatterAction,
    context: MatterAccessContext,
  ): boolean {
    if (actor.status !== 'ACTIVE') {
      return false;
    }

    if (actor.role === UserRole.ADMIN) {
      return true;
    }

    const membership = context.membership;
    if (!membership || membership.revokedAt) {
      return false;
    }

    return permissionsByMatterRole[membership.matterRole].has(action);
  }

  async loadMembership(
    matterId: string,
    userId: string,
  ): Promise<MatterMembership | null> {
    const row = await this.prisma.matterMember.findUnique({
      where: { matterId_userId: { matterId, userId } },
      select: { matterRole: true, revokedAt: true },
    });
    if (!row) {
      return null;
    }
    return { matterRole: row.matterRole, revokedAt: row.revokedAt };
  }

  async assertCan(
    actor: PlatformActor,
    action: MatterAction,
    matterId: string,
  ): Promise<MatterMembership | null> {
    const membership =
      actor.role === UserRole.ADMIN
        ? null
        : await this.loadMembership(matterId, actor.id);
    const allowed = this.can(actor, action, { matterId, membership });
    if (!allowed) {
      return null;
    }
    return membership;
  }
}