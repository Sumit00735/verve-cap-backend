import { ProbeEndpointKey } from '@prisma/client';

export const DEFAULT_PROBE_CACHE_TTL_HOURS = 24;
export const PROBE_SEARCH_CACHE_TTL_HOURS = 6;

export function probeEndpointTtlMs(
  endpoint: ProbeEndpointKey,
  defaultTtlHours: number,
): number {
  if (endpoint === ProbeEndpointKey.SEARCH) {
    return PROBE_SEARCH_CACHE_TTL_HOURS * 60 * 60 * 1000;
  }
  if (endpoint === ProbeEndpointKey.DOCUMENT) {
    return defaultTtlHours * 7 * 24 * 60 * 60 * 1000;
  }
  return defaultTtlHours * 60 * 60 * 1000;
}

export function isProbeRecordFresh(
  fetchedAt: Date,
  endpoint: ProbeEndpointKey,
  defaultTtlHours: number,
  nowMs = Date.now(),
): boolean {
  const ageMs = nowMs - fetchedAt.getTime();
  if (ageMs < 0) {
    return true;
  }
  return ageMs < probeEndpointTtlMs(endpoint, defaultTtlHours);
}