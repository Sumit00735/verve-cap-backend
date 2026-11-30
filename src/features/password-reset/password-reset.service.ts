import { Injectable } from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import type { SessionUser } from '../../core/auth/auth.types';
import { PasswordService } from '../../core/auth/password.service';
import { SessionService } from '../../core/auth/session.service';
import { hashToken, randomToken } from '../../core/auth/token-hash';
import { AppConfigService } from '../../core/config/config.service';
import { AppException } from '../../core/errors/app.exception';
import { PrismaService } from '../../core/prisma/prisma.service';
import { EmailOutboxService } from '../notifications/email-outbox.service';
import type { ChangePasswordInput } from './dto/change-password.dto';

const RESET_MINUTES = 15;

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly config: AppConfigService,
    private readonly mail: EmailOutboxService,
  ) {}

  async requestReset(email: string): Promise<{ accepted: true }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user) {
      const raw = randomToken();
      const expiresAt = new Date(Date.now() + RESET_MINUTES * 60_000);
      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(raw),
          expiresAt,
        },
      });
      const resetUrl = new URL('/reset-password', this.config.env.APP_ORIGIN);
      resetUrl.searchParams.set('token', raw);
      await this.mail.enqueue('password_reset', {
        name: user.name,
        email: user.email,
        resetUrl: resetUrl.toString(),
      });
    }
    return { accepted: true };
  }

  async resetPassword(input: {
    token: string;
    password: string;
  }): Promise<{ ok: true }> {
    let passwordHash: string;
    try {
      passwordHash = await this.passwords.hash(input.password);
    } catch {
      throw new AppException(
        'password_too_short',
        'Use at least 12 characters',
        400,
      );
    }

    const tokenHash = hashToken(input.token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new AppException('invalid_token', 'Reset link is invalid', 400);
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { ok: true };
  }

  async changePassword(
    actor: SessionUser,
    input: ChangePasswordInput,
    request: FastifyRequest,
  ): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.id },
    });
    if (!user) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }

    const currentValid = await this.passwords.verify(
      input.currentPassword,
      user.passwordHash,
    );
    if (!currentValid) {
      throw new AppException(
        'invalid_password',
        'Current password is incorrect',
        400,
      );
    }

    let passwordHash: string;
    try {
      passwordHash = await this.passwords.hash(input.newPassword);
    } catch {
      throw new AppException(
        'password_too_short',
        'Use at least 12 characters',
        400,
      );
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    const familyId = await this.sessions.resolveFamilyId(request);
    if (familyId) {
      await this.sessions.revokeOtherFamilies(user.id, familyId);
    } else {
      await this.sessions.revokeAllSessions(user.id);
    }

    return { ok: true };
  }
}
