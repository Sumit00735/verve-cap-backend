import { Injectable } from '@nestjs/common';
import { AppException } from '../../core/errors/app.exception';
import type { GoogleIdentityPort } from './google-identity.port';
import type { GoogleIdentityProfile } from './google.types';

@Injectable()
export class NoopGoogleIdentityAdapter implements GoogleIdentityPort {
  isConfigured(): boolean {
    return false;
  }

  authorizationUrl(_state: string): string {
    throw new AppException(
      'google_unavailable',
      'Google sign-in is not configured',
      503,
    );
  }

  async exchangeAuthorizationCode(
    _code: string,
  ): Promise<GoogleIdentityProfile> {
    throw new AppException(
      'google_unavailable',
      'Google sign-in is not configured',
      503,
    );
  }
}
