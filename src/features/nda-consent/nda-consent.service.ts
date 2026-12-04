import { Injectable } from '@nestjs/common';
import { MatterRole, UserRole } from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import type { SessionUser } from '../../core/auth/auth.types';
import { AppException } from '../../core/errors/app.exception';
import { MatterPolicyService } from '../../core/matter-access/matter-policy.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import type { AcceptNdaInput } from './dto/accept-nda.dto';

@Injectable()
export class NdaConsentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: MatterPolicyService,
    private readonly activity: ActivityLogService,
  ) {}

  async getStatus(actor: SessionUser, matterId: string) {
    const matter = await this.requireMatterMember(actor, matterId);
    const template = await this.getActiveTemplate();
    const acceptance = await this.prisma.ndaAcceptance.findUnique({
      where: {
        userId_matterId_templateId: {
          userId: actor.id,
          matterId,
          templateId: template.id,
        },
      },
      select: { fullName: true, acceptedAt: true },
    });

    return {
      matterId,
      matterName: matter.name,
      template: this.toTemplate(template),
      status: acceptance ? ('accepted' as const) : ('required' as const),
      acceptance: acceptance
        ? {
            fullName: acceptance.fullName,
            acceptedAt: acceptance.acceptedAt.toISOString(),
          }
        : null,
    };
  }

  async accept(
    actor: SessionUser,
    matterId: string,
    input: AcceptNdaInput,
    request: FastifyRequest,
  ) {
    await this.requireMatterMember(actor, matterId);
    const template = await this.getActiveTemplate();

    const existing = await this.prisma.ndaAcceptance.findUnique({
      where: {
        userId_matterId_templateId: {
          userId: actor.id,
          matterId,
          templateId: template.id,
        },
      },
    });
    if (existing) {
      return {
        ok: true as const,
        status: 'accepted' as const,
        acceptedAt: existing.acceptedAt.toISOString(),
      };
    }

    const ip = request.ip;
    const userAgent = request.headers['user-agent']?.toString().slice(0, 512);

    const row = await this.prisma.ndaAcceptance.create({
      data: {
        userId: actor.id,
        matterId,
        templateId: template.id,
        fullName: input.fullName,
        ip,
        userAgent,
      },
    });

    await this.activity.record({
      actorId: actor.id,
      action: 'nda.accepted',
      targetType: 'matter',
      targetId: matterId,
      detail: template.version.toString(),
    });

    return {
      ok: true as const,
      status: 'accepted' as const,
      acceptedAt: row.acceptedAt.toISOString(),
    };
  }

  async assertProtectedContent(actor: SessionUser, matterId: string): Promise<void> {
    if (actor.role === UserRole.ADMIN) {
      return;
    }

    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (!membership || membership.revokedAt) {
      return;
    }

    if (membership.matterRole !== MatterRole.INVESTOR) {
      return;
    }

    const template = await this.getActiveTemplate();
    const acceptance = await this.prisma.ndaAcceptance.findUnique({
      where: {
        userId_matterId_templateId: {
          userId: actor.id,
          matterId,
          templateId: template.id,
        },
      },
      select: { id: true },
    });

    if (!acceptance) {
      throw new AppException(
        'nda_required',
        'NDA acceptance is required before accessing matter documents',
        403,
      );
    }
  }

  private async requireMatterMember(actor: SessionUser, matterId: string) {
    const matter = await this.prisma.matter.findUnique({
      where: { id: matterId },
      select: { id: true, name: true },
    });
    if (!matter) {
      throw new AppException('not_found', 'Not found', 404);
    }

    if (actor.role === UserRole.ADMIN) {
      return matter;
    }

    const membership = await this.policy.loadMembership(matterId, actor.id);
    if (!membership || membership.revokedAt) {
      throw new AppException('not_found', 'Not found', 404);
    }

    return matter;
  }

  private async getActiveTemplate() {
    const template = await this.prisma.ndaTemplate.findFirst({
      where: { isActive: true },
      orderBy: { version: 'desc' },
    });
    if (!template) {
      throw new AppException(
        'nda_unavailable',
        'No NDA template is configured',
        503,
      );
    }
    return template;
  }

  private toTemplate(template: {
    id: string;
    version: number;
    textHash: string;
    body: string;
  }) {
    return {
      id: template.id,
      version: template.version,
      textHash: template.textHash,
      body: template.body,
    };
  }
}