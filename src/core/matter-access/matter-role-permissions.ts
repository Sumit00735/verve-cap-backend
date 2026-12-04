import { MatterRole } from '@prisma/client';
import type { MatterAction } from './matter-access.types';

const all: MatterAction[] = [
  'view',
  'upload',
  'review',
  'approve',
  'download',
  'manage',
];

export const permissionsByMatterRole: Record<MatterRole, ReadonlySet<MatterAction>> =
  {
    [MatterRole.MATTER_OWNER]: new Set(all),
    [MatterRole.TEAM_MEMBER]: new Set([
      'view',
      'upload',
      'review',
      'approve',
      'download',
      'manage',
    ]),
    [MatterRole.COMPANY_USER]: new Set(['view', 'upload', 'download']),
    [MatterRole.REVIEWER]: new Set(['view', 'review', 'approve', 'download']),
    [MatterRole.PROFESSIONAL_REVIEWER]: new Set([
      'view',
      'review',
      'approve',
    ]),
    [MatterRole.INVESTOR]: new Set(['view', 'download']),
  };