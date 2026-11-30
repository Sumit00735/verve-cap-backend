import { Injectable } from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import {
  DUMMY_LOGIN_PASSWORD_HASH,
  PasswordService,
} from '../../core/auth/password.service';
import { SessionService } from '../../core/auth/session.service';
import { AppException } from '../../core/errors/app.exception';
import { PrismaService } from '../../core/prisma/prisma.service';
import { LoginRateLimitService } from '../../core/security/login-rate-limit.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import type { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly loginRateLimit: LoginRateLimitService,
    private readonly activity: ActivityLogService,
  ) {}

  async login(
    input: LoginDto,
    reply: FastifyReply,
    clientIp: string,
  ): Promise<{ user: ReturnType<SessionService['toSessionUser']> }> {
    await this.loginRateLimit.assertAllowed(clientIp, input.email);

    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user) {
      await this.passwords.verify(input.password, DUMMY_LOGIN_PASSWORD_HASH);
      await this.loginRateLimit.recordFailure(clientIp, input.email);
      throw new AppException(
        'invalid_credentials',
        'Invalid email or password',
        401,
      );
    }

    const valid = await this.passwords.verify(
      input.password,
      user.passwordHash,
    );
    if (!valid) {
      await this.loginRateLimit.recordFailure(clientIp, input.email);
      throw new AppException(
        'invalid_credentials',
        'Invalid email or password',
        401,
      );
    }

    this.sessions.assertCanAuthenticate(user.status);
    await this.sessions.startSession(user, reply);
    await this.loginRateLimit.clearFailures(input.email);

    return { user: this.sessions.toSessionUser(user) };
  }

  async logout(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<{ ok: true }> {
    await this.sessions.endSession(request, reply);
    return { ok: true };
  }

  async refresh(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<{ ok: true }> {
    await this.sessions.refreshSession(request, reply);
    return { ok: true };
  }

  async me(request: FastifyRequest) {
    const user = await this.sessions.resolveUser(request);
    if (!user) {
      return null;
    }

    let impersonation: {
      adminId: string;
      adminName: string;
      adminEmail: string;
    } | null = null;

    if (user.impersonatorId) {
      const admin = await this.prisma.user.findUnique({
        where: { id: user.impersonatorId },
        select: { id: true, name: true, email: true },
      });
      if (admin) {
        impersonation = {
          adminId: admin.id,
          adminName: admin.name,
          adminEmail: admin.email,
        };
      }
    }

    const { impersonatorId: _omit, ...publicUser } = user;
    return { user: publicUser, impersonation };
  }

  async stopImpersonation(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<{
    user: ReturnType<SessionService['toSessionUser']>;
    impersonation: null;
  }> {
    const impersonatorId = await this.sessions.stopImpersonation(request, reply);

    await this.activity.record({
      actorId: impersonatorId.id,
      action: 'user.impersonation_stopped',
      targetType: 'user',
      detail: 'restored admin session',
    });

    return {
      user: this.sessions.toSessionUser(impersonatorId),
      impersonation: null,
    };
  }
}
