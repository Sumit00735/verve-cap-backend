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
import type { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly loginRateLimit: LoginRateLimitService,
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

  me(request: FastifyRequest) {
    return this.sessions.resolveUser(request);
  }
}
