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

export const PROBE_COMPANY_WORKBOOK_SHEETS = [
  { id: 'about-the-company', title: 'About the Company' },
  { id: 'directors', title: 'Directors' },
  { id: 'director-association-history', title: 'Director - Association History' },
  { id: 'other-directorships', title: 'Other Directorships' },
  { id: 'open-charges', title: 'Open Charges' },
  { id: 'structure', title: 'Structure' },
  { id: 'highlights', title: 'Highlights' },
  { id: 'related-party-transactions', title: 'Related Party Transactions' },
  { id: 'director-shareholding', title: 'Director Shareholding' },
  { id: 'shareholding-more-than-5', title: 'Shareholding More Than 5%' },
  { id: 'securities-allotment', title: 'Securities Allotment' },
  { id: 'related-corporates', title: 'Related Corporates' },
  { id: 'standalone-financial-data', title: 'Standalone Financial Data' },
  { id: 'consolidated-financial-data', title: 'Consolidated Financial Data' },
  { id: 'peer-comparison', title: 'Peer Comparison' },
  { id: 'auditors-comments-standalone', title: "Auditors' Comments-Standalone" },
  { id: 'auditors-comments-consolidated', title: "Auditors' Comments-Consolidated" },
  { id: 'gst', title: 'GST' },
  { id: 'epfo-establishments', title: 'EPFO Establishments' },
  { id: 'annexure-financial-parameters', title: 'Annexure - Financial Parameters' },
  { id: 'annexure-gst', title: 'Annexure - GST' },
  { id: 'annexure-epfo-establishments', title: 'Annexure - EPFO Establishments' },
] as const;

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
        out[col.key] = display(rec[col.key]);
      }
      return out;
    }),
  };
}

function humanizeKey(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function tableFromRecords(rows: unknown[], maxColumns = 18): ProbeTable | undefined {
  const records = rows
    .map((row) => asRecord(row))
    .filter((row): row is Record<string, unknown> => row !== null);
  if (records.length === 0) {
    return undefined;
  }
  const keys = new Set<string>();
  for (const rec of records.slice(0, 25)) {
    for (const key of Object.keys(rec)) {
      keys.add(key);
    }
  }
  const columns = Array.from(keys)
    .slice(0, maxColumns)
    .map((key) => ({ key, label: humanizeKey(key) }));
  return tableFrom(records, columns);
}

function firstArray(payload: Record<string, unknown>, keys: string[]): unknown[] {
  for (const key of keys) {
    const value = payload[key];
    const array = asArray(value);
    if (array.length > 0) {
      return array;
    }
    const record = asRecord(value);
    if (record) {
      for (const nested of Object.values(record)) {
        const nestedArray = asArray(nested);
        if (nestedArray.length > 0) {
          return nestedArray;
        }
      }
    }
  }
  return [];
}

function firstRecord(payload: Record<string, unknown>, keys: string[]): Record<string, unknown> | null {
  for (const key of keys) {
    const record = asRecord(payload[key]);
    if (record && Object.keys(record).length > 0) {
      return record;
    }
  }
  return null;
}

function fieldsFromRecord(record: Record<string, unknown> | null): ProbeField[] {
  if (!record) {
    return [];
  }
  return Object.entries(record)
    .map(([label, value]) => ({ label: humanizeKey(label), value: display(value) }))
    .filter((row) => row.value !== '');
}

function emptySection(id: string, title: string): ProbeSection {
  return { id, title };
}

function withContent(id: string, title: string, content: Partial<ProbeSection>): ProbeSection {
  return { id, title, ...content };
}

export function buildProbeCompanyWorkbookSections(
  payload: Record<string, unknown>,
): ProbeSection[] {
  const company = asRecord(payload.company) ?? payload;
  const registered = asRecord(company.registered_address);
  const business = asRecord(company.business_address);
  const lei = asRecord(company.lei);
  const dataStatus = asRecord(payload.data_status);
  const industry = asRecord(payload.industry_segments) ?? firstRecord(payload, ['industry']);

  const builders: Record<string, () => ProbeSection> = {
    'about-the-company': () => {
      const fields = [
        ...fieldsFrom(company, [
          ['Legal Name', 'legal_name'],
          ['CIN', 'cin'],
          ['PAN', 'pan'],
          ['Authorised Capital (Lakh)', 'authorized_capital'],
          ['Paid Up Capital (Lakh)', 'paid_up_capital'],
          ['Sum of Charges (Lakh)', 'sum_of_charges'],
          ['Company Status', 'efiling_status'],
          ['Active Compliance', 'active_compliance'],
          ['Type of entity', 'classification'],
          ['Listing Status', 'status'],
          ['Date of incorporation', 'incorporation_date'],
          ['Last AGM', 'last_agm_date'],
          ['Email', 'email'],
          ['Website', 'website'],
          ['Phone', 'phone'],
          ['Last ROC filing', 'last_filing_date'],
          ['Previous entity name', 'previous_legal_name'],
          ['About the company', 'about_the_company'],
        ]),
        ...fieldsFrom(dataStatus, [
          ['Printed at', 'printed_at'],
          ['Probed at', 'probed_at'],
          ['MCA Master Data updated at', 'mca_master_data_updated_at'],
          ['Documents collected from MCA at', 'documents_collected_from_mca_at'],
          ['Last details updated', 'last_details_updated'],
        ]),
        ...fieldsFrom(industry, [
          ['Industry', 'industry'],
          ['Segment', 'segment'],
        ]),
        ...fieldsFrom(registered, [
          ['Registered full address', 'full_address'],
          ['Registered city', 'city'],
          ['Registered state', 'state'],
          ['Registered pincode', 'pincode'],
        ]),
        ...fieldsFrom(business, [
          ['Business address', 'address_line1'],
          ['Business city', 'city'],
          ['Business state', 'state'],
        ]),
        ...fieldsFrom(lei, [
          ['LEI code', 'number'],
          ['LEI status', 'status'],
        ]),
      ];
      const probeScore = pickString(payload, ['probe_financial_score']);
      if (probeScore) {
        fields.push({ label: 'Probe score', value: probeScore });
      }
      return withContent('about-the-company', 'About the Company', { fields });
    },
    directors: () =>
      withContent('directors', 'Directors', {
        table: tableFrom(asArray(payload.authorized_signatories), [
          { key: 'name', label: 'NAME' },
          { key: 'din', label: 'DIN' },
          { key: 'designation', label: 'PRESENT DESIGNATION' },
          { key: 'date_of_appointment', label: 'PRESENT DESIGNATION APPOINTMENT DATE' },
          { key: 'original_date_of_appointment', label: 'ORIGINAL APPOINTMENT DATE' },
          { key: 'date_of_cessation', label: 'DATE OF CESSATION' },
          { key: 'flags', label: 'FLAGS' },
        ]),
      }),
    'director-association-history': () =>
      withContent('director-association-history', 'Director - Association History', {
        table: tableFromRecords(
          firstArray(payload, [
            'director_association_history',
            'directors_association_history',
            'signatories_association_history',
          ]),
        ),
      }),
    'other-directorships': () =>
      withContent('other-directorships', 'Other Directorships', {
        table:
          tableFromRecords(
            firstArray(payload, [
              'other_directorships',
              'directors_other_directorships',
              'directorships',
            ]),
          ) ??
          tableFrom(asArray(payload.other_directorships), [
            { key: 'director_name', label: 'DIRECTOR NAME' },
            { key: 'legal_name', label: 'CORPORATE NAME' },
            { key: 'cin', label: 'CIN / LLPIN' },
            { key: 'llpin', label: 'CIN / LLPIN' },
            { key: 'corporate_type', label: 'CORPORATE TYPE' },
            { key: 'paid_up_capital', label: 'PAID UP CAPITAL / OBLIGATION OF CONTRIBUTION (Rs. Crore)' },
            { key: 'sum_of_charges', label: 'SUM OF CHARGES (Rs. Crore)' },
            { key: 'incorporation_date', label: 'DATE OF INCORPORATION' },
            { key: 'company_status', label: 'COMPANY / LLP STATUS' },
            { key: 'active_compliance', label: 'ACTIVE COMPLIANCE' },
            { key: 'date_of_appointment', label: 'APPOINTMENT DATE' },
            { key: 'date_of_cessation', label: 'CESSATION DATE' },
          ]),
      }),
    'open-charges': () =>
      withContent('open-charges', 'Open Charges', {
        table: tableFrom(asArray(payload.open_charges), [
          { key: 'serial_number', label: 'SERIAL NUMBER' },
          { key: 'id', label: 'CHARGE ID' },
          { key: 'date', label: 'DATE' },
          { key: 'holder_name', label: 'HOLDER NAME' },
          { key: 'amount', label: 'AMOUNT (Rs. Lakh)' },
          { key: 'type', label: 'STATUS' },
          { key: 'status', label: 'STATUS' },
        ]),
      }),
    structure: () => {
      const rows = firstArray(payload, [
        'shareholdings',
        'shareholdings_summary',
        'shareholding_structure',
        'structure',
      ]);
      return withContent('structure', 'Structure', {
        table: tableFromRecords(rows) ?? tableFrom(rows, [
          { key: 'category', label: 'CATEGORY' },
          { key: 'percentage', label: 'Percentage' },
          { key: 'number_of_shares', label: 'Number of Shares' },
          { key: 'financial_year', label: 'Financial year' },
        ]),
      });
    },
    highlights: () => {
      const highlightObj = firstRecord(payload, ['highlights', 'financial_highlights']);
      const highlightRows = firstArray(payload, ['highlights', 'financial_highlights']);
      if (highlightRows.length > 0) {
        return withContent('highlights', 'Highlights', {
          table: tableFromRecords(highlightRows),
        });
      }
      return withContent('highlights', 'Highlights', {
        fields: fieldsFromRecord(highlightObj),
      });
    },
    'related-party-transactions': () =>
      withContent('related-party-transactions', 'Related Party Transactions', {
        table: tableFromRecords(
          firstArray(payload, [
            'related_party_transactions',
            'related_party_transaction',
          ]),
        ),
      }),
    'director-shareholding': () =>
      withContent('director-shareholding', 'Director Shareholding', {
        table: tableFromRecords(
          firstArray(payload, [
            'director_shareholding',
            'directors_shareholding',
            'director_shareholdings',
          ]),
        ),
      }),
    'shareholding-more-than-5': () =>
      withContent('shareholding-more-than-5', 'Shareholding More Than 5%', {
        table: tableFromRecords(
          firstArray(payload, [
            'shareholding_more_than_five_percent',
            'shareholding_more_than_5_percent',
            'significant_shareholders',
            'shareholders_more_than_5_percent',
          ]),
        ),
      }),
    'securities-allotment': () =>
      withContent('securities-allotment', 'Securities Allotment', {
        table:
          tableFromRecords(firstArray(payload, ['securities_allotment', 'securities_allotments'])) ??
          tableFrom(firstArray(payload, ['securities_allotment']), [
            { key: 'allotment_date', label: 'ALLOTMENT DATE' },
            { key: 'allotment_type', label: 'ALLOTMENT TYPE' },
            { key: 'instrument', label: 'INSTRUMENT' },
            { key: 'amount', label: 'AMOUNT (Rs. Lakh)' },
            { key: 'number_of_securities_allotted', label: 'NO. OF SECURITIES ALLOTTED' },
            { key: 'nominal_value', label: 'NOMINAL VALUE (Rs. Per Share)' },
            { key: 'premium_value', label: 'PREMIUM VALUE (Rs. Per Share)' },
          ]),
      }),
    'related-corporates': () =>
      withContent('related-corporates', 'Related Corporates', {
        table: tableFromRecords(
          firstArray(payload, [
            'related_corporates',
            'associate_entities',
            'associated_entities',
          ]),
        ),
      }),
    'standalone-financial-data': () =>
      withContent('standalone-financial-data', 'Standalone Financial Data', {
        table: tableFromRecords(
          firstArray(payload, [
            'standalone_financials',
            'standalone_financial_data',
            'financials_standalone',
          ]),
        ),
        fields: fieldsFrom(asRecord(payload.financials), [
          ['Filing standard', 'filing_standard'],
          ['Filing type', 'filing_type'],
          ['Financial year', 'financial_year'],
        ]),
      }),
    'consolidated-financial-data': () =>
      withContent('consolidated-financial-data', 'Consolidated Financial Data', {
        table: tableFromRecords(
          firstArray(payload, [
            'consolidated_financials',
            'consolidated_financial_data',
            'financials_consolidated',
          ]),
        ),
      }),
    'peer-comparison': () =>
      withContent('peer-comparison', 'Peer Comparison', {
        table: tableFromRecords(
          firstArray(payload, ['peer_comparison', 'peer_comparisons', 'peers']),
        ),
      }),
    'auditors-comments-standalone': () =>
      withContent('auditors-comments-standalone', "Auditors' Comments-Standalone", {
        table: tableFromRecords(
          firstArray(payload, [
            'auditors_comments_standalone',
            'auditor_comments_standalone',
            'auditors_comments',
          ]),
        ),
      }),
    'auditors-comments-consolidated': () =>
      withContent('auditors-comments-consolidated', "Auditors' Comments-Consolidated", {
        table: tableFromRecords(
          firstArray(payload, [
            'auditors_comments_consolidated',
            'auditor_comments_consolidated',
          ]),
        ),
      }),
    gst: () =>
      withContent('gst', 'GST', {
        table:
          tableFromRecords(asArray(payload.gst_details)) ??
          tableFrom(asArray(payload.gst_details), [
            { key: 'gstin', label: 'GSTIN' },
            { key: 'status', label: 'GSTIN STATUS' },
            { key: 'state', label: 'STATE' },
            { key: 'return_type', label: 'RETURN TYPE' },
            { key: 'latest_filing', label: 'LATEST FILING(S)' },
            { key: 'financial_year', label: 'FINANCIAL YEAR' },
            { key: 'tax_period', label: 'TAX PERIOD' },
            { key: 'date_of_registration', label: 'DATE OF REGISTRATION' },
            { key: 'centre_jurisdiction', label: 'CENTRE JURISDICTION' },
            { key: 'state_jurisdiction', label: 'STATE JURISDICTION' },
            { key: 'taxpayer_type', label: 'TAXPAYER TYPE' },
            { key: 'legal_name', label: 'LEGAL NAME OF BUSINESS' },
            { key: 'trade_name', label: 'TRADE NAME' },
            { key: 'nature_of_business_activities', label: 'NATURE OF BUSINESS ACTIVITIES' },
            { key: 'flags', label: 'FLAGS' },
          ]),
      }),
    'epfo-establishments': () =>
      withContent('epfo-establishments', 'EPFO Establishments', {
        table: tableFromRecords(
          firstArray(payload, [
            'epfo_establishments',
            'epfo',
            'establishments',
          ]),
        ),
      }),
    'annexure-financial-parameters': () =>
      withContent('annexure-financial-parameters', 'Annexure - Financial Parameters', {
        table: tableFromRecords(
          firstArray(payload, [
            'financial_parameters_annexure',
            'annexure_financial_parameters',
            'financial_parameters',
          ]),
        ),
      }),
    'annexure-gst': () =>
      withContent('annexure-gst', 'Annexure - GST', {
        table: tableFromRecords(
          firstArray(payload, [
            'gst_annexure',
            'gst_filing_annexure',
            'gst_filing_details',
          ]),
        ),
      }),
    'annexure-epfo-establishments': () =>
      withContent('annexure-epfo-establishments', 'Annexure - EPFO Establishments', {
        table: tableFromRecords(
          firstArray(payload, [
            'epfo_annexure',
            'epfo_filing_annexure',
            'epfo_filing_details',
          ]),
        ),
      }),
  };

  return PROBE_COMPANY_WORKBOOK_SHEETS.map((sheet) => {
    const build = builders[sheet.id];
    return build ? build() : emptySection(sheet.id, sheet.title);
  });
}