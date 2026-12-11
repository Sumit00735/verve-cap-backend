import { Injectable } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import { AppConfigService } from '../../core/config/config.service';
import { AppException } from '../../core/errors/app.exception';
import type { GoogleIdentityPort } from './google-identity.port';
import type { GoogleIdentityProfile } from './google.types';

@Injectable()
export class GoogleOauthAdapter implements GoogleIdentityPort {
  constructor(private readonly config: AppConfigService) {}

  isConfigured(): boolean {
    return Boolean(
      this.config.env.GOOGLE_CLIENT_ID && this.config.env.GOOGLE_CLIENT_SECRET,
    );
  }

  authorizationUrl(state: string): string {
    return this.client().generateAuthUrl({
      access_type: 'online',
      prompt: 'select_account',
      scope: ['openid', 'email', 'profile'],
      state,
    });
  }

  async exchangeAuthorizationCode(
    code: string,
  ): Promise<GoogleIdentityProfile> {
    const client = this.client();
    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) {
      throw new AppException(
        'google_failed',
        'Google did not return an identity token',
        401,
      );
    }

    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: this.config.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email) {
      throw new AppException(
        'google_failed',
        'Google did not return a verified email',
        401,
      );
    }

    return {
      sub: payload.sub,
      email: payload.email.trim().toLowerCase(),
      emailVerified: payload.email_verified === true,
      name: payload.name ?? null,
    };
  }

  private client(): OAuth2Client {
    if (!this.isConfigured()) {
      throw new AppException(
        'google_unavailable',
        'Google sign-in is not configured',
        503,
      );
    }

    return new OAuth2Client(
      this.config.env.GOOGLE_CLIENT_ID,
      this.config.env.GOOGLE_CLIENT_SECRET,
      this.config.env.GOOGLE_REDIRECT_URI ??
        `${this.config.env.APP_ORIGIN}/api/v1/auth/google/callback`,
    );
  }
}
