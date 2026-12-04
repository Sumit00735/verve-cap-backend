import { UserRole, MatterRole } from '@prisma/client';
import { MatterPolicyService } from './matter-policy.service';

describe('MatterPolicyService', () => {
  const service = new MatterPolicyService({} as never);

  const activeUser = {
    id: 'u1',
    role: UserRole.USER,
    status: 'ACTIVE' as const,
  };

  it('denies by default without membership', () => {
    expect(
      service.can(activeUser, 'view', { matterId: 'm1', membership: null }),
    ).toBe(false);
  });

  it('allows view for company user', () => {
    expect(
      service.can(activeUser, 'view', {
        matterId: 'm1',
        membership: { matterRole: MatterRole.COMPANY_USER, revokedAt: null },
      }),
    ).toBe(true);
  });

  it('denies manage for investor', () => {
    expect(
      service.can(activeUser, 'manage', {
        matterId: 'm1',
        membership: { matterRole: MatterRole.INVESTOR, revokedAt: null },
      }),
    ).toBe(false);
  });

  it('allows admin bypass', () => {
    expect(
      service.can(
        { ...activeUser, role: UserRole.ADMIN },
        'manage',
        { matterId: 'm1', membership: null },
      ),
    ).toBe(true);
  });
});