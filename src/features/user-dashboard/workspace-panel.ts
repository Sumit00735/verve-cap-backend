import { MatterRole, UserRole } from '@prisma/client';

export type WorkspacePanel = 'operator' | 'reviewer' | 'legal' | 'investor';

const OPERATOR_ROLES: ReadonlySet<MatterRole> = new Set([
  MatterRole.MATTER_OWNER,
  MatterRole.TEAM_MEMBER,
  MatterRole.COMPANY_USER,
]);

export const OPERATOR_NAV_KEYS = [
  'user-dashboard',
  'matters',
  'dd-requests',
  'documents',
  'document-review',
  'deal-room',
  'nda-consent',
  'investor-invites',
  'companies',
  'api-integration',
  'profile',
] as const;

export const REVIEWER_NAV_KEYS = [
  'user-dashboard',
  'matters',
  'dd-requests',
  'document-review',
  'documents',
  'deal-room',
  'profile',
] as const;

export const LEGAL_NAV_KEYS = [
  'user-dashboard',
  'document-review',
  'matters',
  'dd-requests',
  'documents',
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
  if (matterRoles.includes(MatterRole.PROFESSIONAL_REVIEWER)) {
    return 'legal';
  }
  if (matterRoles.includes(MatterRole.REVIEWER)) {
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
  if (panel === 'legal') {
    return [...LEGAL_NAV_KEYS];
  }
  if (panel === 'investor') {
    return [...INVESTOR_NAV_KEYS];
  }
  return [...OPERATOR_NAV_KEYS];
}
