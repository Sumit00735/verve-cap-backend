import { MatterRole, UserRole } from '@prisma/client';

export const matterActions = [
  'view',
  'upload',
  'review',
  'approve',
  'download',
  'manage',
] as const;

export type MatterAction = (typeof matterActions)[number];

export type MatterMembership = {
  matterRole: MatterRole;
  revokedAt: Date | null;
};

export type MatterAccessContext = {
  matterId: string;
  membership: MatterMembership | null;
};

export type PlatformActor = {
  id: string;
  role: UserRole;
  status: string;
};