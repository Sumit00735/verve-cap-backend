import { UserRole, UserStatus } from '@prisma/client';

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  company: string;
  contact: string;
  status: UserStatus;
  role: UserRole;
  impersonatorId?: string;
};

export type AccessClaims = {
  sub: string;
  role: UserRole;
  status: UserStatus;
  familyId: string;
  impersonatorId?: string;
};

export type ImpersonationContext = {
  adminId: string;
  adminName: string;
  adminEmail: string;
};
