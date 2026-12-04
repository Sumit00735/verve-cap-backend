import { MatterRole, UserRole, UserStatus } from '@prisma/client';
import { DEFAULT_NDA_TEXT_HASH } from './nda-default-text';

describe('NdaConsent defaults', () => {
  it('keeps the seeded template hash aligned with default body text', () => {
    expect(DEFAULT_NDA_TEXT_HASH).toBe(
      'd63ed0f773b1c137d2b42cf1f093ed22683fc78d46f8cdca022b1e8fa1e2884c',
    );
  });
});

describe('NdaConsent gating', () => {
  it('documents MatterRole.INVESTOR is the gated role', () => {
    expect(MatterRole.INVESTOR).toBe('INVESTOR');
    expect(UserRole.ADMIN).toBe('ADMIN');
    expect(UserStatus.ACTIVE).toBe('ACTIVE');
  });
});