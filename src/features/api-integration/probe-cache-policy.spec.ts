import { ProbeEndpointKey } from '@prisma/client';
import {
  isProbeRecordFresh,
  probeEndpointTtlMs,
} from './probe-cache-policy';

describe('probe-cache-policy', () => {
  it('uses shorter TTL for search', () => {
    expect(probeEndpointTtlMs(ProbeEndpointKey.SEARCH, 24)).toBe(6 * 60 * 60 * 1000);
    expect(probeEndpointTtlMs(ProbeEndpointKey.COMPREHENSIVE, 24)).toBe(24 * 60 * 60 * 1000);
  });

  it('treats records inside TTL as fresh', () => {
    const fetchedAt = new Date('2025-01-01T12:00:00.000Z');
    const now = new Date('2025-01-01T18:00:00.000Z').getTime();
    expect(
      isProbeRecordFresh(fetchedAt, ProbeEndpointKey.BASE, 24, now),
    ).toBe(true);
  });

  it('treats records outside TTL as stale', () => {
    const fetchedAt = new Date('2025-01-01T00:00:00.000Z');
    const now = new Date('2025-01-03T00:00:00.000Z').getTime();
    expect(
      isProbeRecordFresh(fetchedAt, ProbeEndpointKey.COMPREHENSIVE, 24, now),
    ).toBe(false);
  });
});