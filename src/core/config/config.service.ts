import { Injectable } from '@nestjs/common';
import { type Env, parseEnv } from './env.schema';

@Injectable()
export class AppConfigService {
  readonly env: Env;

  constructor() {
    this.env = parseEnv();
  }

  get nodeEnv(): Env['NODE_ENV'] {
    return this.env.NODE_ENV;
  }

  get port(): number {
    return this.env.PORT;
  }

  get isProduction(): boolean {
    return this.env.NODE_ENV === 'production';
  }

  get documentMaxBytes(): number {
    return this.env.DOCUMENT_MAX_BYTES;
  }

  get s3Config(): {
    endpoint: string;
    region: string;
    bucket: string;
    accessKey: string;
    secretKey: string;
  } {
    return {
      endpoint: this.env.S3_ENDPOINT,
      region: this.env.S3_REGION,
      bucket: this.env.S3_BUCKET,
      accessKey: this.env.S3_ACCESS_KEY,
      secretKey: this.env.S3_SECRET_KEY,
    };
  }

  get probeConfigured(): boolean {
    return (
      this.env.PROBE_TRANSPORT === 'http' && Boolean(this.env.PROBE_API_KEY)
    );
  }

  get probeSandbox(): boolean {
    return this.env.PROBE_PATH_PREFIX.toLowerCase().includes('sandbox');
  }

  get enabledFeatures(): string[] {
    const raw = this.env.FEATURES_ENABLED;
    if (!raw?.trim()) {
      return [];
    }
    return raw
      .split(',')
      .map((key) => key.trim())
      .filter(Boolean);
  }
}
