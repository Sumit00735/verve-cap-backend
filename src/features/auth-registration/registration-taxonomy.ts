import { UserCategory, UserSubRole } from '@prisma/client';

export const subRolesByCategory: Record<UserCategory, readonly UserSubRole[]> = {
  PRACTICING_PROFESSIONAL: [
    UserSubRole.CA,
    UserSubRole.CS,
    UserSubRole.PCS,
    UserSubRole.LAWYER,
    UserSubRole.REGISTERED_VALUER,
  ],
  ADVISOR_INTERMEDIARY: [
    UserSubRole.MERCHANT_BANKER,
    UserSubRole.INVESTMENT_BANKER,
    UserSubRole.MA_CORPORATE_ADVISOR,
    UserSubRole.SEBI_RIA,
  ],
  CORPORATE_MANAGEMENT: [
    UserSubRole.DIRECTOR,
    UserSubRole.PROMOTER,
    UserSubRole.CFO,
    UserSubRole.COMPLIANCE_OFFICER,
    UserSubRole.MANAGEMENT,
  ],
  INVESTOR_MARKET: [
    UserSubRole.ANCHOR_INVESTOR,
    UserSubRole.RETAIL_INVESTOR,
    UserSubRole.HNI,
    UserSubRole.INSTITUTIONAL_INVESTOR,
    UserSubRole.ANALYST,
    UserSubRole.GENERAL_USER,
  ],
};

export const sebiRequiredSubRoles: ReadonlySet<UserSubRole> = new Set([
  UserSubRole.MERCHANT_BANKER,
  UserSubRole.SEBI_RIA,
]);

export function subRoleBelongsToCategory(
  category: UserCategory,
  subRole: UserSubRole,
): boolean {
  return subRolesByCategory[category].includes(subRole);
}

export function normalizeContact(value: string): string {
  return value.replace(/\D/g, '');
}
