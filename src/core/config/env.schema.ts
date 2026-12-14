import { z } from 'zod';
import { BRAND_MAIL_FROM } from '../brand';

const nodeEnvSchema = z.enum(['development', 'test', 'production']);

export const envSchema = z
  .object({
    NODE_ENV: nodeEnvSchema.default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    APP_ORIGIN: z.string().url().default('http://127.0.0.1:3000'),
    DATABASE_URL: z
      .string()
      .min(1)
      .default(
        'postgresql://dealdesk:dealdesk@127.0.0.1:5432/dealdesk?schema=public',
      ),
    REDIS_URL: z.string().min(1).default('redis://127.0.0.1:6379'),
    SENTRY_DSN: z.string().url().optional(),
    FEATURES_ENABLED: z.string().optional(),
    COOKIE_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    SESSION_SECRET: z
      .string()
      .min(32)
      .default('dev-only-session-secret-min-32-chars'),
    ACCESS_TOKEN_MINUTES: z.coerce.number().int().min(5).max(60).default(10),
    REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).max(90).default(14),
    MAIL_TRANSPORT: z.enum(['smtp', 'noop']).optional(),
    MAIL_SMTP_HOST: z.string().min(1).default('127.0.0.1'),
    MAIL_SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
    MAIL_FROM: z.string().email().default(BRAND_MAIL_FROM),
    REGISTRATION_VERIFY_TEST_CODE: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
    S3_ENDPOINT: z.string().url().default('http://127.0.0.1:9000'),
    S3_REGION: z.string().min(1).default('us-east-1'),
    S3_BUCKET: z.string().min(1).default('dealdesk'),
    S3_ACCESS_KEY: z.string().min(1).default('dealdesk'),
    S3_SECRET_KEY: z.string().min(1).default('dealdeskdesk'),
    DOCUMENT_MAX_BYTES: z.coerce
      .number()
      .int()
      .min(1024)
      .max(104857600)
      .default(52428800),
    PROBE_TRANSPORT: z.enum(['http', 'noop']).optional(),
    PROBE_API_KEY: z.string().min(1).optional(),
    PROBE_BASE_URL: z.string().url().default('https://api.probe42.in'),
    PROBE_PATH_PREFIX: z.string().min(1).default('probe_pro_sandbox'),
    PROBE_REPORTS_PREFIX: z.string().min(1).default('probe_reports_sandbox'),
    PROBE_API_KEY_HEADER: z.string().min(1).default('x-api-key'),
    PROBE_API_VERSION: z.string().min(1).default('1.3'),
    PROBE_AES_KEY: z.string().min(1).optional(),
    PROBE_AES_IV: z.string().min(1).optional(),
    PROBE_CACHE_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    GOOGLE_TRANSPORT: z.enum(['oauth', 'noop']).optional(),
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    GOOGLE_REDIRECT_URI: z.string().url().optional(),
  })
  .strict()
  .transform((data) => {
    const mailTransport =
      data.MAIL_TRANSPORT ??
      (data.NODE_ENV === 'test' ? ('noop' as const) : ('smtp' as const));
    const googleTransport =
      data.GOOGLE_TRANSPORT ??
      (data.NODE_ENV === 'test' ||
      !data.GOOGLE_CLIENT_ID ||
      !data.GOOGLE_CLIENT_SECRET
        ? ('noop' as const)
        : ('oauth' as const));
    const probeApiKey = data.PROBE_API_KEY?.trim() || undefined;
    return {
      ...data,
      PROBE_API_KEY: probeApiKey,
      MAIL_TRANSPORT: mailTransport,
      PROBE_TRANSPORT:
        data.NODE_ENV === 'test' || !probeApiKey
          ? ('noop' as const)
          : (data.PROBE_TRANSPORT ?? ('http' as const)),
      GOOGLE_TRANSPORT: googleTransport,
    };
  });

export type Env = z.infer<typeof envSchema>;

const envKeys = [
  'NODE_ENV',
  'PORT',
  'APP_ORIGIN',
  'DATABASE_URL',
  'REDIS_URL',
  'SENTRY_DSN',
  'FEATURES_ENABLED',
  'COOKIE_SECURE',
  'SESSION_SECRET',
  'ACCESS_TOKEN_MINUTES',
  'REFRESH_TOKEN_DAYS',
  'MAIL_TRANSPORT',
  'MAIL_SMTP_HOST',
  'MAIL_SMTP_PORT',
  'MAIL_FROM',
  'REGISTRATION_VERIFY_TEST_CODE',
  'S3_ENDPOINT',
  'S3_REGION',
  'S3_BUCKET',
  'S3_ACCESS_KEY',
  'S3_SECRET_KEY',
  'DOCUMENT_MAX_BYTES',
  'PROBE_TRANSPORT',
  'PROBE_API_KEY',
  'PROBE_BASE_URL',
  'PROBE_PATH_PREFIX',
  'PROBE_REPORTS_PREFIX',
  'PROBE_API_KEY_HEADER',
  'PROBE_API_VERSION',
  'PROBE_AES_KEY',
  'PROBE_AES_IV',
  'PROBE_CACHE_TTL_HOURS',
  'GOOGLE_TRANSPORT',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
] as const;

export function pickEnv(
  source: NodeJS.ProcessEnv,
): Record<string, string | undefined> {
  return Object.fromEntries(envKeys.map((key) => [key, source[key]]));
}

export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(pickEnv(source));
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid configuration: ${detail}`);
  }
  if (parsed.data.NODE_ENV === 'production' && !parsed.data.COOKIE_SECURE) {
    throw new Error(
      'Invalid configuration: COOKIE_SECURE must be true in production',
    );
  }
  if (
    parsed.data.NODE_ENV === 'production' &&
    parsed.data.REGISTRATION_VERIFY_TEST_CODE
  ) {
    throw new Error(
      'Invalid configuration: REGISTRATION_VERIFY_TEST_CODE is not allowed in production',
    );
  }
  return parsed.data;
}
