import { MatterRole, UserRole } from '@prisma/client';
import {
  INVESTOR_NAV_KEYS,
  navKeysForPanel,
  resolveWorkspacePanel,
} from './workspace-panel';

describe('workspace panel', () => {
  it('gives admins and staff the operator workspace', () => {
    expect(resolveWorkspacePanel(UserRole.ADMIN, [MatterRole.INVESTOR])).toBe(
      'operator',
    );
    expect(resolveWorkspacePanel(UserRole.STAFF, [])).toBe('operator');
  });

  it('uses operator when the user owns or works a matter', () => {
    expect(
      resolveWorkspacePanel(UserRole.USER, [
        MatterRole.INVESTOR,
        MatterRole.MATTER_OWNER,
      ]),
    ).toBe('operator');
  });

  it('uses reviewer when that is the only matter role', () => {
    expect(
      resolveWorkspacePanel(UserRole.USER, [MatterRole.PROFESSIONAL_REVIEWER]),
    ).toBe('reviewer');
  });

  it('uses investor for EXTERNAL users and investor-only members', () => {
    expect(resolveWorkspacePanel(UserRole.EXTERNAL, [])).toBe('investor');
    expect(resolveWorkspacePanel(UserRole.USER, [MatterRole.INVESTOR])).toBe(
      'investor',
    );
  });

  it('defaults empty USER accounts to operator so Phase 2 nav is visible', () => {
    expect(resolveWorkspacePanel(UserRole.USER, [])).toBe('operator');
    expect(navKeysForPanel('operator')).toEqual(
      expect.arrayContaining(['matters', 'deal-room', 'nda-consent']),
    );
    expect(navKeysForPanel('investor')).toEqual([...INVESTOR_NAV_KEYS]);
  });
});
