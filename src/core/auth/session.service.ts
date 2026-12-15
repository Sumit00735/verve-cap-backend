import { Injectable } from '@nestjs/common';
import { User, UserRole, UserStatus } from '@prisma/client';
import { FastifyReply, FastifyRequest } from 'fastify';
import jwt from 'jsonwebtoken';
import { AppConfigService } from '../config/config.service';
import { AppException } from '../errors/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import type { SessionUser } from './auth.types';
import { hashToken, randomToken } from './token-hash';

const ACCESS_COOKIE = 'vc_at';
const REFRESH_COOKIE = 'vc_rt';
const IMPERSONATION_BACKUP_COOKIE = 'vc_imp_rt';

@Injectable()
export class SessionService {
  private readonly secret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {
    this.secret = this.config.env.SESSION_SECRET;
  }

  async startSession(user: User, reply: FastifyReply): Promise<void> {
    const familyId = randomToken(16);
    const refreshToken = await this.createRefreshToken(user.id, familyId);
    const accessToken = this.signAccessToken(user, familyId);
    this.setCookies(reply, accessToken, refreshToken);
  }

  async refreshSession(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    const raw = this.readRefreshCookie(request);
    if (!raw) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }

    const tokenHash = hashToken(raw);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      if (stored) {
        await this.revokeFamily(stored.familyId);
      }
      throw new AppException('unauthorized', 'Sign in required', 401);
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const refreshToken = await this.createRefreshToken(
      stored.userId,
      stored.familyId,
    );
    const impersonatorId = this.readImpersonatorIdFromAccess(request);
    const accessToken = this.signAccessToken(
      stored.user,
      stored.familyId,
      impersonatorId,
    );
    this.setCookies(reply, accessToken, refreshToken);
  }

  async resolveFamilyId(request: FastifyRequest): Promise<string | null> {
    const raw = this.readRefreshCookie(request);
    if (!raw) {
      return null;
    }
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(raw) },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      return null;
    }
    return stored.familyId;
  }

  async revokeOtherFamilies(
    userId: string,
    keepFamilyId: string,
  ): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
        familyId: { not: keepFamilyId },
      },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllSessions(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async endSession(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    const raw = this.readRefreshCookie(request);
    if (raw) {
      const tokenHash = hashToken(raw);
      const stored = await this.prisma.refreshToken.findUnique({
        where: { tokenHash },
      });
      if (stored) {
        await this.revokeFamily(stored.familyId);
      }
    }
    this.clearCookies(reply);
    this.clearImpersonationBackup(reply);
  }

  async startImpersonation(
    request: FastifyRequest,
    reply: FastifyReply,
    target: User,
    impersonatorId: string,
  ): Promise<void> {
    if (this.readImpersonatorIdFromAccess(request)) {
      throw new AppException(
        'bad_request',
        'Stop impersonation before switching users',
        400,
      );
    }

    const adminRefresh = this.readRefreshCookie(request);
    if (!adminRefresh) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }

    const adminStored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(adminRefresh) },
      include: { user: true },
    });
    if (
      !adminStored ||
      adminStored.revokedAt ||
      adminStored.expiresAt < new Date() ||
      adminStored.userId !== impersonatorId ||
      adminStored.user.role !== UserRole.ADMIN
    ) {
      throw new AppException('unauthorized', 'Sign in required', 401);
    }

    this.setImpersonationBackupCookie(reply, adminRefresh);

    const familyId = randomToken(16);
    const refreshToken = await this.createRefreshToken(target.id, familyId);
    const accessToken = this.signAccessToken(
      target,
      familyId,
      impersonatorId,
    );
    this.setCookies(reply, accessToken, refreshToken);
  }

  async stopImpersonation(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<User> {
    const impersonatorId = this.readImpersonatorIdFromAccess(request);
    if (!impersonatorId) {
      throw new AppException('bad_request', 'Not impersonating', 400);
    }

    const impersonatedRefresh = this.readRefreshCookie(request);
    if (impersonatedRefresh) {
      const impersonatedStored = await this.prisma.refreshToken.findUnique({
        where: { tokenHash: hashToken(impersonatedRefresh) },
      });
      if (impersonatedStored) {
        await this.revokeFamily(impersonatedStored.familyId);
      }
    }

    const backupRefresh = this.readImpersonationBackup(request);
    if (!backupRefresh) {
      this.clearCookies(reply);
      throw new AppException('unauthorized', 'Sign in required', 401);
    }

    const adminStored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(backupRefresh) },
      include: { user: true },
    });
    if (
      !adminStored ||
      adminStored.revokedAt ||
      adminStored.expiresAt < new Date() ||
      adminStored.userId !== impersonatorId ||
      adminStored.user.role !== UserRole.ADMIN
    ) {
      this.clearCookies(reply);
      this.clearImpersonationBackup(reply);
      throw new AppException('unauthorized', 'Sign in required', 401);
    }

    await this.prisma.refreshToken.update({
      where: { id: adminStored.id },
      data: { revokedAt: new Date() },
    });

    const refreshToken = await this.createRefreshToken(
      adminStored.userId,
      adminStored.familyId,
    );
    const accessToken = this.signAccessToken(
      adminStored.user,
      adminStored.familyId,
    );
    this.setCookies(reply, accessToken, refreshToken);
    this.clearImpersonationBackup(reply);

    return adminStored.user;
  }

  async resolveUser(request: FastifyRequest): Promise<SessionUser | null> {
    const access = request.cookies?.[ACCESS_COOKIE];
    if (!access) {
      return null;
    }

    let userId: string;
    try {
      const payload = jwt.verify(access, this.secret) as jwt.JwtPayload;
      if (typeof payload.sub !== 'string') {
        return null;
      }
      userId = payload.sub;
    } catch {
      return null;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      return null;
    }

    const impersonatorId = this.readImpersonatorIdFromAccess(request);
    return this.toSessionUser(user, impersonatorId);
  }

  toSessionUser(user: User, impersonatorId?: string): SessionUser {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      company: user.company,
      contact: user.contact,
      status: user.status,
      role: user.role,
      ...(impersonatorId ? { impersonatorId } : {}),
    };
  }

  private signAccessToken(
    user: User,
    familyId: string,
    impersonatorId?: string,
  ): string {
    const expiresMinutes = this.config.env.ACCESS_TOKEN_MINUTES;
    const payload: Record<string, string> = {
      role: user.role,
      status: user.status,
      familyId,
    };
    if (impersonatorId) {
      payload.imp = impersonatorId;
    }
    return jwt.sign(payload, this.secret, {
      subject: user.id,
      expiresIn: `${expiresMinutes}m`,
    });
  }

  private readImpersonatorIdFromAccess(
    request: FastifyRequest,
  ): string | undefined {
    const access = request.cookies?.[ACCESS_COOKIE];
    if (!access) {
      return undefined;
    }
    try {
      const payload = jwt.verify(access, this.secret) as jwt.JwtPayload;
      return typeof payload.imp === 'string' ? payload.imp : undefined;
    } catch {
      return undefined;
    }
  }

  private async createRefreshToken(
    userId: string,
    familyId: string,
  ): Promise<string> {
    const raw = randomToken();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + this.config.env.REFRESH_TOKEN_DAYS);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        familyId,
        tokenHash: hashToken(raw),
        expiresAt,
      },
    });

    return raw;
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private setCookies(
    reply: FastifyReply,
    accessToken: string,
    refreshToken: string,
  ): void {
    const secure = this.config.env.COOKIE_SECURE;
    const sameSite = secure ? 'strict' : 'lax';
    const accessSeconds = this.config.env.ACCESS_TOKEN_MINUTES * 60;
    const refreshSeconds = this.config.env.REFRESH_TOKEN_DAYS * 86400;

    void reply.setCookie(ACCESS_COOKIE, accessToken, {
      httpOnly: true,
      secure,
      sameSite,
      path: '/',
      maxAge: accessSeconds,
    });
    void reply.setCookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure,
      sameSite,
      path: '/',
      maxAge: refreshSeconds,
    });
  }

  private clearCookies(reply: FastifyReply): void {
    const secure = this.config.env.COOKIE_SECURE;
    const sameSite = secure ? 'strict' : 'lax';
    void reply.clearCookie(ACCESS_COOKIE, { path: '/', secure, sameSite });
    void reply.clearCookie(REFRESH_COOKIE, { path: '/', secure, sameSite });
  }

  private setImpersonationBackupCookie(
    reply: FastifyReply,
    refreshToken: string,
  ): void {
    const secure = this.config.env.COOKIE_SECURE;
    const sameSite = secure ? 'strict' : 'lax';
    const refreshSeconds = this.config.env.REFRESH_TOKEN_DAYS * 86400;
    void reply.setCookie(IMPERSONATION_BACKUP_COOKIE, refreshToken, {
      httpOnly: true,
      secure,
      sameSite,
      path: '/',
      maxAge: refreshSeconds,
    });
  }

  private clearImpersonationBackup(reply: FastifyReply): void {
    const secure = this.config.env.COOKIE_SECURE;
    const sameSite = secure ? 'strict' : 'lax';
    void reply.clearCookie(IMPERSONATION_BACKUP_COOKIE, {
      path: '/',
      secure,
      sameSite,
    });
  }

  private readImpersonationBackup(
    request: FastifyRequest,
  ): string | undefined {
    const value = request.cookies?.[IMPERSONATION_BACKUP_COOKIE];
    return typeof value === 'string' ? value : undefined;
  }

  private readRefreshCookie(request: FastifyRequest): string | undefined {
    const value = request.cookies?.[REFRESH_COOKIE];
    return typeof value === 'string' ? value : undefined;
  }

  assertCanAuthenticate(status: UserStatus): void {
    if (
      status === UserStatus.REJECTED ||
      status === UserStatus.SUSPENDED ||
      status === UserStatus.DEACTIVATED
    ) {
      throw new AppException(
        'account_blocked',
        'This account cannot sign in',
        403,
      );
    }
  }

  assertActive(user: SessionUser): void {
    if (user.impersonatorId) {
      return;
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw new AppException(
        'account_not_active',
        'Account is not active',
        403,
      );
    }
  }

  assertAdmin(user: SessionUser): void {
    if (user.role !== UserRole.ADMIN) {
      throw new AppException('not_found', 'Not found', 404);
    }
  }
}
