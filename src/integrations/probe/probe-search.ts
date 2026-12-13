import { asArray, asRecord, pickString } from './probe-payload';
import type { ProbeSearchHit } from './probe.types';

export function probeNameSearchQuery(name: string): Record<string, string> {
  const term = name.trim();
  return {
    filters: JSON.stringify({
      nameStartsWith: term,
      entityType: ['company', 'llp'],
    }),
    limit: '25',
  };
}

export function parseProbeSearchHits(body: unknown): ProbeSearchHit[] {
  const root = asRecord(body);
  if (!root) {
    return [];
  }
  const envelope = asRecord(root.data) ?? root;
  const entities = asRecord(envelope.entities);
  const companies = entities
    ? asArray(entities.companies)
    : asArray(envelope.companies);
  const llps = entities ? asArray(entities.llps) : asArray(envelope.llps);
  const hits: ProbeSearchHit[] = [];
  for (const row of companies) {
    const hit = rowToHit(asRecord(row), 'COMPANY');
    if (hit) {
      hits.push(hit);
    }
  }
  for (const row of llps) {
    const hit = rowToHit(asRecord(row), 'LLP');
    if (hit) {
      hits.push(hit);
    }
  }
  return hits;
}

function rowToHit(
  rec: Record<string, unknown> | null,
  kind: ProbeSearchHit['kind'],
): ProbeSearchHit | null {
  if (!rec) {
    return null;
  }
  const identifier = pickString(
    rec,
    kind === 'COMPANY' ? ['cin', 'CIN'] : ['llpin', 'LLPIN'],
  );
  const legalName = pickString(rec, [
    'legal_name',
    'legalName',
    'name',
    'company_name',
    'companyName',
  ]);
  if (!identifier || !legalName) {
    return null;
  }
  return {
    kind,
    legalName,
    identifier,
    status: pickString(rec, ['status', 'efiling_status', 'company_status']),
  };
}