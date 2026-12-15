import { asArray, asRecord, pickString } from '../../integrations/probe/probe-payload';
import { buildProbeCompanyWorkbookSections } from './probe-company-workbook';

export type ProbeField = { label: string; value: string };
export type ProbeTable = {
  columns: { key: string; label: string }[];
  rows: Record<string, string>[];
};
export type ProbeSection = {
  id: string;
  title: string;
  fields?: ProbeField[];
  table?: ProbeTable;
};

function display(value: unknown): string {
  if (value == null) {
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value);
}

function fieldsFrom(
  obj: Record<string, unknown> | null,
  mapping: [string, string][],
): ProbeField[] {
  if (!obj) {
    return [];
  }
  return mapping
    .map(([label, key]) => ({ label, value: display(obj[key]) }))
    .filter((row) => row.value !== '');
}

function tableFrom(
  rows: unknown[],
  columns: { key: string; label: string }[],
): ProbeTable | undefined {
  if (rows.length === 0) {
    return undefined;
  }
  return {
    columns,
    rows: rows.map((row) => {
      const rec = asRecord(row) ?? {};
      const out: Record<string, string> = {};
      for (const col of columns) {
        const nested = col.key.includes('.')
          ? col.key.split('.').reduce<unknown>((acc, part) => {
              const current = asRecord(acc);
              return current ? current[part] : undefined;
            }, rec)
          : rec[col.key];
        out[col.key] = display(nested);
      }
      return out;
    }),
  };
}

export function extractLastDetailsUpdated(payload: Record<string, unknown>): string | null {
  const status = asRecord(payload.data_status) ?? payload;
  return pickString(status, ['last_details_updated', 'lastDetailsUpdated']);
}

export function extractLastUpdated(payload: Record<string, unknown>): string | null {
  const meta = asRecord(payload.metadata) ?? payload;
  return pickString(meta, ['last_updated', 'lastUpdated']);
}

export function buildCompanySections(
  payload: Record<string, unknown>,
): ProbeSection[] {
  return buildProbeCompanyWorkbookSections(payload);
}

export function buildLlpSections(payload: Record<string, unknown>): ProbeSection[] {
  const llp = asRecord(payload.llp) ?? payload;
  return [
    {
      id: 'overview',
      title: 'Key statistics',
      fields: fieldsFrom(llp, [
        ['Legal name', 'legal_name'],
        ['LLPIN', 'llpin'],
        ['PAN', 'pan'],
        ['Status', 'efiling_status'],
        ['Type of entity', 'classification'],
        ['Date of incorporation', 'incorporation_date'],
        ['Total obligation of contribution (INR)', 'total_obligation_of_contribution'],
        ['Total contribution received (INR)', 'total_contribution_received'],
        ['Sum of charges (INR)', 'sum_of_charges'],
        ['Email', 'email'],
        ['Website', 'website'],
      ]),
    },
    {
      id: 'directors',
      title: 'Directors / designated partners',
      table: tableFrom(asArray(payload.directors ?? payload.authorized_signatories), [
        { key: 'name', label: 'Name' },
        { key: 'din', label: 'DIN' },
        { key: 'designation', label: 'Designation' },
        { key: 'date_of_appointment', label: 'Appointed' },
      ]),
    },
    {
      id: 'charges',
      title: 'Open charges',
      table: tableFrom(asArray(payload.open_charges), [
        { key: 'id', label: 'Charge ID' },
        { key: 'type', label: 'Status' },
      ]),
    },
  ].filter(
    (section) =>
      (section.fields && section.fields.length > 0) ||
      (section.table && section.table.rows.length > 0),
  );
}

export function buildPnpSections(payload: Record<string, unknown>): ProbeSection[] {
  const pnp = asRecord(payload.pnp) ?? payload;
  return [
    {
      id: 'overview',
      title: 'Overview',
      fields: fieldsFrom(pnp, [
        ['Legal name', 'legal_name'],
        ['PAN', 'pan'],
      ]),
    },
    {
      id: 'businesses',
      title: 'Businesses',
      table: tableFrom(asArray(pnp.businesses ?? payload.businesses), [
        { key: 'gstin', label: 'GSTIN' },
        { key: 'legal_name', label: 'Legal name' },
        { key: 'trade_name', label: 'Trade name' },
        { key: 'entity_status', label: 'Status' },
        { key: 'entity_type', label: 'Type' },
      ]),
    },
    {
      id: 'credit',
      title: 'Credit ratings',
      table: tableFrom(asArray(payload.credit_ratings), [
        { key: 'rating_date', label: 'Date' },
        { key: 'rating', label: 'Rating' },
        { key: 'rating_agency', label: 'Agency' },
      ]),
    },
  ].filter(
    (section) =>
      (section.fields && section.fields.length > 0) ||
      (section.table && section.table.rows.length > 0),
  );
}

export function buildDirectorSections(
  payload: Record<string, unknown>,
): ProbeSection[] {
  const director = asRecord(payload.director) ?? payload;
  const network = asRecord(director.network) ?? asRecord(payload.network);
  return [
    {
      id: 'director',
      title: 'Director details',
      fields: fieldsFrom(director, [
        ['Name', 'name'],
        ['PAN', 'pan'],
        ['DIN', 'din'],
        ['DIN status', 'din_status'],
        ['Date of birth', 'date_of_birth'],
        ['Age', 'age'],
        ['Gender', 'gender'],
        ['Nationality', 'nationality'],
      ]),
    },
    {
      id: 'companies',
      title: 'Other directorships — companies',
      table: tableFrom(asArray(network?.companies ?? payload.companies), [
        { key: 'legal_name', label: 'Company' },
        { key: 'cin', label: 'CIN' },
        { key: 'company_status', label: 'Status' },
        { key: 'designation', label: 'Designation' },
      ]),
    },
    {
      id: 'llps',
      title: 'Other directorships — LLPs',
      table: tableFrom(asArray(network?.llps ?? payload.llps), [
        { key: 'legal_name', label: 'LLP' },
        { key: 'llpin', label: 'LLPIN' },
        { key: 'status', label: 'Status' },
        { key: 'designation', label: 'Designation' },
      ]),
    },
  ].filter(
    (section) =>
      (section.fields && section.fields.length > 0) ||
      (section.table && section.table.rows.length > 0),
  );
}

const PROBE_DOC_ID_KEYS = [
  'doc_id',
  'document_id',
  'doc-id',
  'docId',
  'mca_doc_id',
  'mca_document_id',
  'filing_doc_id',
] as const;

const FINANCIAL_DOC_ID_ROOTS = [
  'financials',
  'nbfc_financials',
  'standalone_financials',
  'standalone_financial_data',
  'financials_standalone',
  'consolidated_financials',
  'consolidated_financial_data',
  'financials_consolidated',
] as const;

const ANNUAL_FILING_DOC_ID_ROOTS = [
  'shareholdings_summary',
  'shareholdings',
  'annual_return',
  'annual_returns',
  'contribution_details',
] as const;

function uniqueDocIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    const trimmed = id.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function collectDocIdsFromPayloadRoots(
  payload: Record<string, unknown>,
  roots: readonly string[],
): string[] {
  const ids: string[] = [];
  for (const key of roots) {
    if (payload[key] !== undefined) {
      ids.push(...collectProbeDocIds(payload[key]));
    }
  }
  return uniqueDocIds(ids);
}

export function collectProbeDocIds(value: unknown, maxDepth = 10): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  function walk(node: unknown, depth: number): void {
    if (depth > maxDepth || node === null || node === undefined) {
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        walk(item, depth + 1);
      }
      return;
    }
    const rec = asRecord(node);
    if (!rec) {
      return;
    }
    for (const key of PROBE_DOC_ID_KEYS) {
      const id = pickString(rec, [key]);
      if (id && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    for (const child of Object.values(rec)) {
      walk(child, depth + 1);
    }
  }

  walk(value, 0);
  return out;
}

export function creditDocIds(payload: Record<string, unknown>): string[] {
  return uniqueDocIds([
    ...collectProbeDocIds(payload.credit_ratings),
    ...collectProbeDocIds(payload.credit_rating_rationale),
  ]);
}

export function financialStatementDocIds(
  payload: Record<string, unknown>,
): string[] {
  return collectDocIdsFromPayloadRoots(payload, FINANCIAL_DOC_ID_ROOTS);
}

export function annualFilingDocIds(payload: Record<string, unknown>): string[] {
  return collectDocIdsFromPayloadRoots(payload, ANNUAL_FILING_DOC_ID_ROOTS);
}

export function probeDocumentIdsForCatalog(
  payload: Record<string, unknown>,
  catalogType: string,
): string[] {
  switch (catalogType) {
    case 'aoc4':
      return financialStatementDocIds(payload);
    case 'mgt7':
      return annualFilingDocIds(payload);
    case 'form8':
      return collectProbeDocIds(payload.financials);
    case 'form11':
      return collectProbeDocIds(payload.contribution_details);
    case 'credit_rationale':
      return creditDocIds(payload);
    default:
      return [];
  }
}
