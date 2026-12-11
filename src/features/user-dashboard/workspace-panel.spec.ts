import { MatterRole, UserRole } from '@prisma/client';
import {
  INVESTOR_NAV_KEYS,
  LEGAL_NAV_KEYS,
  REVIEWER_NAV_KEYS,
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

  it('uses reviewer for document reviewers', () => {
    expect(resolveWorkspacePanel(UserRole.USER, [MatterRole.REVIEWER])).toBe(
      'reviewer',
    );
    expect(navKeysForPanel('reviewer')).toEqual([...REVIEWER_NAV_KEYS]);
  });

  it('uses legal for professional reviewers', () => {
    expect(
      resolveWorkspacePanel(UserRole.USER, [MatterRole.PROFESSIONAL_REVIEWER]),
    ).toBe('legal');
    expect(navKeysForPanel('legal')).toEqual([...LEGAL_NAV_KEYS]);
  });

  it('uses investor for EXTERNAL users and investor-only members', () => {
    expect(resolveWorkspacePanel(UserRole.EXTERNAL, [])).toBe('investor');
    expect(resolveWorkspacePanel(UserRole.USER, [MatterRole.INVESTOR])).toBe(
      'investor',
    );
    expect(navKeysForPanel('investor')).toEqual([...INVESTOR_NAV_KEYS]);
  });

  it('defaults empty USER accounts to operator so Phase 2 nav is visible', () => {
    expect(resolveWorkspacePanel(UserRole.USER, [])).toBe('operator');
    expect(navKeysForPanel('operator')).toEqual(
      expect.arrayContaining(['matters', 'dd-requests', 'deal-room', 'nda-consent']),
    );
  });
});
