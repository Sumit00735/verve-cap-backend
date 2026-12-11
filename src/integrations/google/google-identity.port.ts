import type { GoogleIdentityProfile } from './google.types';

export const GOOGLE_IDENTITY_PORT = Symbol('GOOGLE_IDENTITY_PORT');

export interface GoogleIdentityPort {
  isConfigured(): boolean;
  authorizationUrl(state: string): string;
  exchangeAuthorizationCode(code: string): Promise<GoogleIdentityProfile>;
}
