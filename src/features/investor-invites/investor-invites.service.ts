import { Injectable } from '@nestjs/common';
import {
  InvitationStatus,
  MatterRole,
  UserStatus,
} from '@prisma/client';
import { randomInt } from 'node:crypto';
import type { SessionUser } from '../../core/auth/auth.types';
import { hashToken, randomToken } from '../../core/auth/token-hash';
import { AppConfigService } from '../../core/config/config.service';
import { AppException } from '../../core/errors/app.exception';
import { MatterPolicyService } from '../../core/matter-access/matter-policy.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { RedisService } from '../../core/redis/redis.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { EmailOutboxService } from '../notifications/email-outbox.service';
import type { CreateInvitationInput } from './dto/create-invitation.dto';

const INVITE_TTL_MS = 48 * 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

@Injectable()
export class InvestorInvitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: MatterPolicyService,
    private readonly config: AppConfigService,
    private readonly mail: EmailOutboxService,
    private readonly redis: RedisService,
    private readonly activity: ActivityLogService,
  ) {}

  async create(actor: SessionUser, matterId: string, input: CreateInvitationInput) {
    await this.requireManage(actor, matterId);
    const email = input.email.trim().toLowerCase();

    const open = await this.prisma.matterInvitation.findFirst({
      where: {
        matterId,
        email,
        status: InvitationStatus.SENT,
        expiresAt: { gt: new Date() },
      },
    });
    if (open) {
      throw new AppException(
        'duplicate_invitation',
        'An active invitation already exists for this email',
        409,
      );
    }

    const matter = await this.prisma.matter.findUnique({
      where: { id: matterId },
      select: { name: true },
    });
    if (!matter) {
      throw new AppException('not_found', 'Not found', 404);
    }

    const rawToken = randomToken();
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

    const row = await this.prisma.matterInvitation.create({
      data: {
        matterId,
        email,
        name: input.name,
        organisation: input.organisation,
        tokenHash: hashToken(rawToken),
        expiresAt,
        invitedById: actor.id,
      },
    });

    const inviteUrl = new URL('/invite/accept', this.config.env.APP_ORIGIN);
    inviteUrl.searchParams.set('token', rawToken);

    await this.mail.enqueue('matter_invitation', {
      name: input.name,
      email,
      matterName: matter.name,
      inviteUrl: inviteUrl.toString(),
      organisation: input.organisation,
    });

    await this.activity.record({
      actorId: actor.id,
      action: 'invitation.sent',
      targetType: 'matter',
      targetId: matterId,
      detail: row.id,
    });

    return this.toSummary(row);
  }

  async listForMatter(actor: SessionUser, matterId: string) {
    await this.requireView(actor, matterId);
    const rows = await this.prisma.matterInvitation.findMany({
      where: { matterId },
      orderBy: { createdAt: 'desc' },
    });
    const synced = await Promise.all(rows.map((row) => this.syncExpiry(row)));
    return { items: synced.map((row) => this.toSummary(row)) };
  }

  async revoke(actor: SessionUser, matterId: string, invitationId: string) {
    await this.requireManage(actor, matterId);
    const invite = await this.prisma.matterInvitation.findFirst({
      where: { id: invitationId, matterId },
    });
    if (!invite || invite.status !== InvitationStatus.SENT) {
      throw new AppException('not_found', 'Not found', 404);
    }
    const updated = await this.prisma.matterInvitation.update({
      where: { id: invitationId },
      data: { status: InvitationStatus.REVOKED, revokedAt: new Date() },
    });
    await this.activity.record({
      actorId: actor.id,
      action: 'invitation.revoked',
      targetType: 'matter',
      targetId: matterId,
      detail: invitationId,
    });
    return this.toSummary(updated);
  }

  async preview(token: string) {
    const invite = await this.loadActiveInvite(token);
    const matter = await this.prisma.matter.findUnique({
      where: { id: invite.matterId },
      select: { name: true },
    });
    if (!matter) {
      throw new AppException('not_found', 'Not found', 404);
    }
    return {
      name: invite.name,
      email: invite.email,
      organisation: invite.organisation,
      matterName: matter.name,
      expiresAt: invite.expiresAt.toISOString(),
    };
  }

  async requestOtp(token: string) {
    const invite = await this.loadActiveInvite(token);
    await this.assertOtpRateLimit(invite.tokenHash);

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.invitationOtpChallenge.create({
      data: {
        invitationId: invite.id,
        codeHash: hashToken(code),
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    });

    await this.mail.enqueue('invitation_otp', {
      name: invite.name,
      email: invite.email,
      verificationCode: code,
    });

    return { sent: true as const };
  }

  async verifyOtp(token: string, code: string) {
    const invite = await this.loadActiveInvite(token);

    const challenge = await this.prisma.invitationOtpChallenge.findFirst({
      where: {
        invitationId: invite.id,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge) {
      throw new AppException('bad_request', 'Request a new code', 400);
    }
    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      throw new AppException('bad_request', 'Too many attempts', 400);
    }

    const matches = challenge.codeHash === hashToken(code);
    if (!matches) {
      await this.prisma.invitationOtpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new AppException('bad_request', 'Invalid code', 400);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.invitationOtpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      });
      await tx.matterInvitation.update({
        where: { id: invite.id },
        data: {
          status: InvitationStatus.ACCEPTED,
          acceptedAt: new Date(),
        },
      });

      const user = await tx.user.findUnique({
        where: { email: invite.email },
        select: { id: true, status: true },
      });
      if (user?.status === UserStatus.ACTIVE) {
        const existing = await tx.matterMember.findUnique({
          where: {
            matterId_userId: { matterId: invite.matterId, userId: user.id },
          },
        });
        if (existing && !existing.revokedAt) {
          await tx.matterMember.update({
            where: { id: existing.id },
            data: { matterRole: MatterRole.INVESTOR },
          });
        } else if (existing) {
          await tx.matterMember.update({
            where: { id: existing.id },
            data: {
              matterRole: MatterRole.INVESTOR,
              revokedAt: null,
              invitedById: invite.invitedById,
            },
          });
        } else {
          await tx.matterMember.create({
            data: {
              matterId: invite.matterId,
              userId: user.id,
              matterRole: MatterRole.INVESTOR,
              invitedById: invite.invitedById,
            },
          });
        }
      }
    });

    const user = await this.prisma.user.findUnique({
      where: { email: invite.email },
      select: { id: true, status: true },
    });

    return {
      ok: true as const,
      matterId: invite.matterId,
      requiresRegistration: !user || user.status !== UserStatus.ACTIVE,
    };
  }

  private async loadActiveInvite(rawToken: string) {
    const tokenHash = hashToken(rawToken);
    const invite = await this.prisma.matterInvitation.findUnique({
      where: { tokenHash },
    });
    if (!invite) {
      throw new AppException('not_found', 'Not found', 404);
    }
    const refreshed = await this.syncExpiry(invite);
    if (refreshed.status === InvitationStatus.REVOKED) {
      throw new AppException('not_found', 'Not found', 404);
    }
    if (refreshed.status === InvitationStatus.EXPIRED) {
      throw new AppException('invitation_expired', 'Invitation expired', 410);
    }
    if (refreshed.status === InvitationStatus.ACCEPTED) {
      throw new AppException('invitation_accepted', 'Already accepted', 409);
    }
    return refreshed;
  }

  private async syncExpiry<
    T extends { id: string; status: InvitationStatus; expiresAt: Date },
  >(invite: T): Promise<T> {
    if (
      invite.status !== InvitationStatus.SENT ||
      invite.expiresAt >= new Date()
    ) {
      return invite;
    }
    await this.prisma.matterInvitation.update({
      where: { id: invite.id },
      data: { status: InvitationStatus.EXPIRED },
    });
    return { ...invite, status: InvitationStatus.EXPIRED };
  }

  private async assertOtpRateLimit(tokenHash: string): Promise<void> {
    const key = `invitation:otp:${tokenHash}`;
    const count = await this.redis.incrWithExpiry(key, 60);
    if (count > 1) {
      throw new AppException(
        'rate_limited',
        'Wait before requesting another code',
        429,
      );
    }
  }

  private async requireView(actor: SessionUser, matterId: string): Promise<void> {
    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (!this.policy.can(actor, 'view', { matterId, membership })) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }

  private async requireManage(actor: SessionUser, matterId: string): Promise<void> {
    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (!this.policy.can(actor, 'manage', { matterId, membership })) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }

  private toSummary(row: {
    id: string;
    matterId: string;
    email: string;
    name: string;
    organisation: string | null;
    status: InvitationStatus;
    expiresAt: Date;
    acceptedAt: Date | null;
    revokedAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: row.id,
      matterId: row.matterId,
      email: row.email,
      name: row.name,
      organisation: row.organisation,
      status: row.status,
      expiresAt: row.expiresAt.toISOString(),
      acceptedAt: row.acceptedAt?.toISOString() ?? null,
      revokedAt: row.revokedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}