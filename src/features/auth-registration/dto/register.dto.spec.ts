import { UserCategory, UserSubRole } from '@prisma/client';
import { registerSchema } from './register.dto';

const base = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  contact: '9876543210',
  password: 'LongEnough-Pass1',
  verificationCode: '123456',
};

describe('registerSchema taxonomy', () => {
  it('accepts a matching category and subRole', () => {
    const parsed = registerSchema.safeParse({
      ...base,
      category: UserCategory.PRACTICING_PROFESSIONAL,
      subRole: UserSubRole.CA,
      firmName: 'Ada & Co',
      membershipNo: 'M-100',
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects subRole outside category', () => {
    const parsed = registerSchema.safeParse({
      ...base,
      category: UserCategory.INVESTOR_MARKET,
      subRole: UserSubRole.CA,
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects unknown subRole enum value', () => {
    const parsed = registerSchema.safeParse({
      ...base,
      category: UserCategory.INVESTOR_MARKET,
      subRole: 'NOT_A_REAL_ROLE',
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects unknown category', () => {
    const parsed = registerSchema.safeParse({
      ...base,
      category: 'OTHER',
      subRole: UserSubRole.GENERAL_USER,
    });
    expect(parsed.success).toBe(false);
  });
});