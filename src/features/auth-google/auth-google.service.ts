import { Inject, Injectable } from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import { SessionService } from '../../core/auth/session.service';
import { randomToken } from '../../core/auth/token-hash';
import { AppConfigService } from '../../core/config/config.service';
import { AppException } from '../../core/errors/app.exception';
import { PrismaService } from '../../core/prisma/prisma.service';
import { LoginRateLimitService } from '../../core/security/login-rate-limit.service';
import {
  GOOGLE_IDENTITY_PORT,
  type GoogleIdentityPort,
} from '../../integrations/google/google-identity.port';
import { ActivityLogService } from '../activity-log/activity-log.service';

const STATE_COOKIE = 'vc_g_state';
const STATE_MAX_AGE = 10 * 60;
const GOOGLE_RATE_KEY = 'google';

@Injectable()
export class AuthGoogleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly config: AppConfigService,
    private readonly loginRateLimit: LoginRateLimitService,
    private readonly activity: ActivityLogService,
    @Inject(GOOGLE_IDENTITY_PORT)
    private readonly google: GoogleIdentityPort,
  ) {}

  available(): { available: boolean } {
    return { available: this.google.isConfigured() };
  }

  async start(
    reply: FastifyReply,
    clientIp: string,
  ): Promise<string> {
    if (!this.google.isConfigured()) {
      return this.appUrl('/sign-in?error=google_unavailable');
    }

    await this.loginRateLimit.assertAllowed(clientIp, GOOGLE_RATE_KEY);

    const state = randomToken(24);
    this.setStateCookie(reply, state);
    return this.google.authorizationUrl(state);
  }

  async callback(
    request: FastifyRequest,
    reply: FastifyReply,
    clientIp: string,
  ): Promise<string> {
    const query = request.query as Record<string, string | undefined>;
    this.clearStateCookie(reply);

    if (query.error) {
      return this.appUrl('/sign-in?error=google_denied');
    }

    const expected = request.cookies?.[STATE_COOKIE];
    if (
      typeof expected !== 'string' ||
      !query.state ||
      query.state !== expected
    ) {
      return this.appUrl('/sign-in?error=google_failed');
    }

    if (!query.code) {
      return this.appUrl('/sign-in?error=google_failed');
    }

    try {
      await this.loginRateLimit.assertAllowed(clientIp, GOOGLE_RATE_KEY);
      const profile = await this.google.exchangeAuthorizationCode(query.code);
      if (!profile.emailVerified) {
        await this.loginRateLimit.recordFailure(clientIp, GOOGLE_RATE_KEY);
        return this.appUrl('/sign-in?error=google_unverified');
      }

      const user =
        (await this.prisma.user.findUnique({
          where: { googleSub: profile.sub },
        })) ??
        (await this.prisma.user.findUnique({
          where: { email: profile.email },
        }));

      if (!user) {
        return this.appUrl(
          `/register?from=google&email=${encodeURIComponent(profile.email)}`,
        );
      }

      this.sessions.assertCanAuthenticate(user.status);

      if (!user.googleSub) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { googleSub: profile.sub },
        });
      } else if (user.googleSub !== profile.sub) {
        throw new AppException(
          'google_failed',
          'This Google account does not match the registered email',
          401,
        );
      }

      await this.sessions.startSession(user, reply);
      await this.loginRateLimit.clearFailures(GOOGLE_RATE_KEY);
      await this.activity.record({
        actorId: user.id,
        action: 'user.login_google',
        targetType: 'user',
        targetId: user.id,
      });

      if (user.status === 'PENDING') {
        return this.appUrl('/register/pending');
      }
      if (user.role === 'ADMIN') {
        return this.appUrl('/admin?welcome=1');
      }
      return this.appUrl('/app?welcome=1');
    } catch (error) {
      if (error instanceof AppException && error.code === 'account_blocked') {
        return this.appUrl('/sign-in?error=account_blocked');
      }
      if (error instanceof AppException && error.code === 'rate_limited') {
        return this.appUrl('/sign-in?error=rate_limited');
      }
      await this.loginRateLimit.recordFailure(clientIp, GOOGLE_RATE_KEY);
      return this.appUrl('/sign-in?error=google_failed');
    }
  }

  private appUrl(path: string): string {
    return `${this.config.env.APP_ORIGIN}${path}`;
  }

  private setStateCookie(reply: FastifyReply, state: string): void {
    const secure = this.config.env.COOKIE_SECURE;
    void reply.setCookie(STATE_COOKIE, state, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: STATE_MAX_AGE,
    });
  }

  private clearStateCookie(reply: FastifyReply): void {
    const secure = this.config.env.COOKIE_SECURE;
    void reply.clearCookie(STATE_COOKIE, {
      path: '/',
      secure,
      sameSite: 'lax',
    });
  }
}
