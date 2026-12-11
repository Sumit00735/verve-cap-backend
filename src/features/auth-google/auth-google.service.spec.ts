import { UserRole, UserStatus } from '@prisma/client';
import { AuthGoogleService } from './auth-google.service';

function replyMock() {
  return {
    setCookie: jest.fn(),
    clearCookie: jest.fn(),
  };
}

describe('AuthGoogleService', () => {
  const user = {
    id: 'user-1',
    email: 'pat@example.com',
    googleSub: null as string | null,
    status: UserStatus.ACTIVE,
    role: UserRole.USER,
  };

  function build(overrides: {
    google?: Partial<{
      isConfigured: () => boolean;
      authorizationUrl: (state: string) => string;
      exchangeAuthorizationCode: (code: string) => Promise<{
        sub: string;
        email: string;
        emailVerified: boolean;
        name: string | null;
      }>;
    }>;
    findBySub?: unknown;
    findByEmail?: unknown;
  } = {}) {
    const prisma = {
      user: {
        findUnique: jest
          .fn()
          .mockImplementation(async (args: { where: { googleSub?: string; email?: string } }) => {
            if (args.where.googleSub) {
              return overrides.findBySub ?? null;
            }
            if (args.where.email) {
              return overrides.findByEmail === undefined ? user : overrides.findByEmail;
            }
            return null;
          }),
        update: jest.fn().mockResolvedValue({ ...user, googleSub: 'sub-1' }),
      },
    };
    const sessions = {
      assertCanAuthenticate: jest.fn(),
      startSession: jest.fn().mockResolvedValue(undefined),
    };
    const loginRateLimit = {
      assertAllowed: jest.fn().mockResolvedValue(undefined),
      recordFailure: jest.fn().mockResolvedValue(undefined),
      clearFailures: jest.fn().mockResolvedValue(undefined),
    };
    const activity = { record: jest.fn().mockResolvedValue(undefined) };
    const google = {
      isConfigured: () => true,
      authorizationUrl: () => 'https://accounts.google.com/o/oauth2/v2/auth',
      exchangeAuthorizationCode: jest.fn().mockResolvedValue({
        sub: 'sub-1',
        email: 'pat@example.com',
        emailVerified: true,
        name: 'Pat',
      }),
      ...overrides.google,
    };

    const service = new AuthGoogleService(
      prisma as never,
      sessions as never,
      { env: { APP_ORIGIN: 'http://127.0.0.1:3000', COOKIE_SECURE: false } } as never,
      loginRateLimit as never,
      activity as never,
      google as never,
    );

    return { service, prisma, sessions, google };
  }

  it('starts Google OAuth when configured', async () => {
    const { service } = build();
    const reply = replyMock();
    const url = await service.start(reply as never, '127.0.0.1');
    expect(url).toContain('accounts.google.com');
    expect(reply.setCookie).toHaveBeenCalled();
  });

  it('links Google to an existing email and sends the user to the workspace', async () => {
    const { service, sessions, prisma } = build();
    const reply = replyMock();
    const request = {
      cookies: { vc_g_state: 'abc' },
      query: { state: 'abc', code: 'ok' },
    };
    const url = await service.callback(request as never, reply as never, '1.1.1.1');
    expect(sessions.startSession).toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalled();
    expect(url).toBe('http://127.0.0.1:3000/app');
  });

  it('sends unknown Google emails to registration', async () => {
    const { service } = build({ findBySub: null, findByEmail: null });
    const reply = replyMock();
    const request = {
      cookies: { vc_g_state: 'abc' },
      query: { state: 'abc', code: 'ok' },
    };
    const url = await service.callback(request as never, reply as never, '1.1.1.1');
    expect(url).toContain('/register?from=google&email=pat%40example.com');
  });

  it('rejects unverified Google emails', async () => {
    const { service, sessions } = build({
      google: {
        exchangeAuthorizationCode: jest.fn().mockResolvedValue({
          sub: 'sub-1',
          email: 'pat@example.com',
          emailVerified: false,
          name: 'Pat',
        }),
      },
    });
    const reply = replyMock();
    const request = {
      cookies: { vc_g_state: 'abc' },
      query: { state: 'abc', code: 'ok' },
    };
    const url = await service.callback(request as never, reply as never, '1.1.1.1');
    expect(sessions.startSession).not.toHaveBeenCalled();
    expect(url).toContain('google_unverified');
  });
});
