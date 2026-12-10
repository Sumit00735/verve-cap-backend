import { MatterRole, UserRole } from '@prisma/client';

export type WorkspacePanel = 'operator' | 'reviewer' | 'investor';

const OPERATOR_ROLES: ReadonlySet<MatterRole> = new Set([
  MatterRole.MATTER_OWNER,
  MatterRole.TEAM_MEMBER,
  MatterRole.COMPANY_USER,
]);

const REVIEWER_ROLES: ReadonlySet<MatterRole> = new Set([
  MatterRole.REVIEWER,
  MatterRole.PROFESSIONAL_REVIEWER,
]);

export const OPERATOR_NAV_KEYS = [
  'user-dashboard',
  'companies',
  'matters',
  'dd-requests',
  'documents',
  'document-review',
  'investor-invites',
  'nda-consent',
  'deal-room',
  'api-integration',
  'profile',
] as const;

export const REVIEWER_NAV_KEYS = [
  'user-dashboard',
  'matters',
  'documents',
  'document-review',
  'deal-room',
  'nda-consent',
  'profile',
] as const;

export const INVESTOR_NAV_KEYS = [
  'user-dashboard',
  'deal-room',
  'nda-consent',
  'profile',
] as const;

export function resolveWorkspacePanel(
  platformRole: UserRole,
  matterRoles: MatterRole[],
): WorkspacePanel {
  if (platformRole === UserRole.ADMIN || platformRole === UserRole.STAFF) {
    return 'operator';
  }
  if (matterRoles.some((role) => OPERATOR_ROLES.has(role))) {
    return 'operator';
  }
  if (matterRoles.some((role) => REVIEWER_ROLES.has(role))) {
    return 'reviewer';
  }
  if (
    platformRole === UserRole.EXTERNAL ||
    matterRoles.includes(MatterRole.INVESTOR)
  ) {
    return 'investor';
  }
  return 'operator';
}

export function navKeysForPanel(panel: WorkspacePanel): string[] {
  if (panel === 'reviewer') {
    return [...REVIEWER_NAV_KEYS];
  }
  if (panel === 'investor') {
    return [...INVESTOR_NAV_KEYS];
  }
  return [...OPERATOR_NAV_KEYS];
}
