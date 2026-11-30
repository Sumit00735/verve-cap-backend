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

export const indianMobilePattern = /^[6-9]\d{9}$/;

export const indianMobileMessage = 'Enter a 10-digit Indian mobile number';

export function normalizeContact(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }
  return digits;
}
