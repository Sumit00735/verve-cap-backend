import { UserRole, UserStatus } from '@prisma/client';
import { SessionService } from './session.service';

describe('SessionService.assertActive', () => {
  const service = Object.create(SessionService.prototype) as SessionService;

  it('allows impersonated sessions when the target user is not ACTIVE', () => {
    expect(() =>
      service.assertActive({
        id: 'target',
        email: 'user@example.com',
        name: 'User',
        company: '',
        contact: '',
        status: UserStatus.PENDING,
        role: UserRole.USER,
        impersonatorId: 'admin-id',
      }),
    ).not.toThrow();
  });

  it('blocks non-active users without impersonation', () => {
    expect(() =>
      service.assertActive({
        id: 'target',
        email: 'user@example.com',
        name: 'User',
        company: '',
        contact: '',
        status: UserStatus.PENDING,
        role: UserRole.USER,
      }),
    ).toThrow('Account is not active');
  });
});