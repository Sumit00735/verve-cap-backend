import type { ProbeEntityKind } from './probe.types';

export function isProbeCompanyCin(value: string): boolean {
  return /^[UL]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/.test(value.trim().toUpperCase());
}

export function isProbeLlpin(value: string): boolean {
  return /^[A-Z]{3}-\d{4}$/.test(value.trim().toUpperCase());
}

export function isProbePan(value: string): boolean {
  return /^[A-Z]{5}\d{4}[A-Z]$/.test(value.trim().toUpperCase());
}

export function isProbeTrackableIdentifier(
  kind: ProbeEntityKind,
  identifier: string,
): boolean {
  const id = identifier.trim();
  if (kind === 'COMPANY') {
    return isProbeCompanyCin(id);
  }
  if (kind === 'LLP') {
    return isProbeLlpin(id);
  }
  return isProbePan(id);
}