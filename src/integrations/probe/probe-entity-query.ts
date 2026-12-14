import type { ProbeEntityKind } from './probe.types';

export function probeEntityIdentifierQuery(
  kind: ProbeEntityKind,
): Record<string, string> {
  if (kind === 'COMPANY') {
    return { identifier_type: 'CIN' };
  }
  if (kind === 'LLP') {
    return { identifier_type: 'LLPIN' };
  }
  return { identifier_type: 'PAN' };
}