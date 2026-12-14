import {
  isProbeCompanyCin,
  isProbeLlpin,
  isProbeTrackableIdentifier,
} from './probe-identifier';

describe('probe identifiers', () => {
  it('accepts valid CIN', () => {
    expect(isProbeCompanyCin('U12345AB1234PLC123456')).toBe(true);
    expect(isProbeTrackableIdentifier('COMPANY', 'U12345AB1234PLC123456')).toBe(true);
  });

  it('rejects search terms and junk ids', () => {
    expect(isProbeCompanyCin('JIO')).toBe(false);
    expect(isProbeTrackableIdentifier('COMPANY', 'JIO')).toBe(false);
  });

  it('accepts LLP', () => {
    expect(isProbeLlpin('AAA-1234')).toBe(true);
    expect(isProbeTrackableIdentifier('LLP', 'AAA-1234')).toBe(true);
  });
});