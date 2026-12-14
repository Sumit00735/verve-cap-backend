import { asArray, asRecord, pickString } from '../../integrations/probe/probe-payload';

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
  const company = asRecord(payload.company) ?? payload;
  const registered = asRecord(company.registered_address);
  const business = asRecord(company.business_address);
  const lei = asRecord(company.lei);
  const sections: ProbeSection[] = [
    {
      id: 'overview',
      title: 'Key statistics',
      fields: fieldsFrom(company, [
        ['Company name', 'legal_name'],
        ['CIN', 'cin'],
        ['PAN', 'pan'],
        ['Status', 'efiling_status'],
        ['Active compliance', 'active_compliance'],
        ['Type of entity', 'classification'],
        ['Listing status', 'status'],
        ['Date of incorporation', 'incorporation_date'],
        ['Last AGM', 'last_agm_date'],
        ['Authorized capital (INR)', 'authorized_capital'],
        ['Paid up capital (INR)', 'paid_up_capital'],
        ['Sum of charges (INR)', 'sum_of_charges'],
        ['Email', 'email'],
        ['Website', 'website'],
        ['Last ROC filing', 'last_filing_date'],
      ]),
    },
    {
      id: 'addresses',
      title: 'Addresses and LEI',
      fields: [
        ...fieldsFrom(registered, [
          ['Registered full address', 'full_address'],
          ['Registered city', 'city'],
          ['Registered state', 'state'],
          ['Registered pincode', 'pincode'],
        ]),
        ...fieldsFrom(business, [
          ['Business address line 1', 'address_line1'],
          ['Business city', 'city'],
          ['Business state', 'state'],
        ]),
        ...fieldsFrom(lei, [
          ['LEI code', 'number'],
          ['LEI status', 'status'],
        ]),
      ],
    },
    {
      id: 'directors',
      title: 'Director details',
      table: tableFrom(asArray(payload.authorized_signatories), [
        { key: 'name', label: 'Name' },
        { key: 'din', label: 'DIN' },
        { key: 'pan', label: 'PAN' },
        { key: 'designation', label: 'Designation' },
        { key: 'date_of_appointment', label: 'Appointed' },
        { key: 'din_status', label: 'DIN status' },
      ]),
    },
    {
      id: 'charges',
      title: 'Open charges',
      table: tableFrom(asArray(payload.open_charges), [
        { key: 'id', label: 'Charge ID' },
        { key: 'type', label: 'Status' },
        { key: 'amount', label: 'Amount' },
        { key: 'holder_name', label: 'Holder' },
      ]),
    },
    {
      id: 'shareholding',
      title: 'Shareholding summary',
      table: tableFrom(asArray(payload.shareholdings_summary), [
        { key: 'category', label: 'Category' },
        { key: 'percentage', label: 'Shareholding %' },
        { key: 'number_of_shares', label: 'Shares' },
      ]),
    },
    {
      id: 'gst',
      title: 'GST',
      table: tableFrom(asArray(payload.gst_details), [
        { key: 'gstin', label: 'GSTIN' },
        { key: 'status', label: 'Status' },
        { key: 'state', label: 'State' },
      ]),
    },
    {
      id: 'credit',
      title: 'Credit ratings',
      table: tableFrom(asArray(payload.credit_ratings), [
        { key: 'rating_date', label: 'Date' },
        { key: 'rating', label: 'Rating' },
        { key: 'rating_agency', label: 'Agency' },
        { key: 'amount', label: 'Amount' },
      ]),
    },
    {
      id: 'legal',
      title: 'Legal history',
      table: tableFrom(asArray(payload.legal_history), [
        { key: 'case_number', label: 'Case' },
        { key: 'court', label: 'Court' },
        { key: 'status', label: 'Status' },
      ]),
    },
    {
      id: 'score',
      title: 'Probe score',
      fields: fieldsFrom(asRecord(payload.probe_financial_score) ?? payload, [
        ['Probe score', 'probe_financial_score'],
      ]),
    },
  ];
  const financials = asRecord(payload.financials);
  if (financials) {
    sections.splice(5, 0, {
      id: 'financials',
      title: 'Financial data',
      fields: fieldsFrom(financials, [
        ['Filing standard', 'filing_standard'],
        ['Filing type', 'filing_type'],
        ['Financial year', 'financial_year'],
      ]),
    });
  }
  return sections.filter(
    (section) =>
      (section.fields && section.fields.length > 0) ||
      (section.table && section.table.rows.length > 0),
  );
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

const PROBE_DOC_ID_KEYS = ['doc_id', 'document_id', 'doc-id', 'docId'] as const;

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
  return [
    ...collectProbeDocIds(payload.credit_ratings),
    ...collectProbeDocIds(payload.credit_rating_rationale),
  ];
}

export function financialStatementDocIds(
  payload: Record<string, unknown>,
): string[] {
  return [
    ...collectProbeDocIds(payload.financials),
    ...collectProbeDocIds(payload.nbfc_financials),
  ];
}

export function annualFilingDocIds(payload: Record<string, unknown>): string[] {
  return [
    ...collectProbeDocIds(payload.shareholdings_summary),
    ...collectProbeDocIds(payload.contribution_details),
  ];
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
