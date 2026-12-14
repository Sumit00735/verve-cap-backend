import { asArray, asRecord } from '../../integrations/probe/probe-payload';

export type ProbeGstTable = {
  columns: { key: string; label: string }[];
  rows: Record<string, string>[];
};

function cell(value: unknown): string {
  if (value == null || value === '') {
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return '';
}

function filingsForGstRecord(record: Record<string, unknown>): Record<string, unknown>[] {
  return asArray(record.filings ?? record.filing_details ?? record.latest_filings)
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => item !== null);
}

function latestFiling(record: Record<string, unknown>): Record<string, unknown> | null {
  const filings = filingsForGstRecord(record);
  return filings[0] ?? null;
}

const GST_SUMMARY_COLUMNS: { key: string; label: string }[] = [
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
];

export function buildGstSummaryTable(payload: Record<string, unknown>): ProbeGstTable {
  const rows: Record<string, string>[] = [];
  for (const item of asArray(payload.gst_details)) {
    const record = asRecord(item);
    if (!record) {
      continue;
    }
    const latest = latestFiling(record);
    rows.push({
      gstin: cell(record.gstin),
      status: cell(record.status ?? record.gstin_status),
      state: cell(record.state),
      return_type: cell(latest?.return_type ?? record.return_type),
      latest_filing: cell(latest?.date_of_filing ?? record.latest_filing),
      financial_year: cell(latest?.financial_year ?? record.financial_year),
      tax_period: cell(latest?.tax_period ?? record.tax_period),
      date_of_registration: cell(record.date_of_registration),
      centre_jurisdiction: cell(record.centre_jurisdiction),
      state_jurisdiction: cell(record.state_jurisdiction),
      taxpayer_type: cell(record.taxpayer_type),
      legal_name: cell(record.legal_name ?? record.legal_name_of_business),
      trade_name: cell(record.trade_name),
      nature_of_business_activities: cell(record.nature_of_business_activities),
      flags: cell(record.flags),
    });
  }
  return { columns: GST_SUMMARY_COLUMNS, rows };
}

const GST_ANNEXURE_COLUMNS: { key: string; label: string }[] = [
  { key: 'gstin', label: 'GSTIN' },
  { key: 'return_type', label: 'RETURN TYPE' },
  { key: 'financial_year', label: 'FINANCIAL YEAR' },
  { key: 'tax_period', label: 'TAX PERIOD' },
  { key: 'filing_due_date', label: 'FILING DUE DATE' },
  { key: 'date_of_filing', label: 'DATE OF FILING' },
  { key: 'status', label: 'STATUS' },
];

export function buildGstAnnexureTable(payload: Record<string, unknown>): ProbeGstTable {
  const annexRows = gstAnnexureRowRecords(payload);
  const extra = annexRows.length > 0 ? annexRows : [];
  return { columns: GST_ANNEXURE_COLUMNS, rows: extra };
}

export function gstAnnexureRowRecords(payload: Record<string, unknown>): Record<string, string>[] {
  const rows: Record<string, string>[] = [];
  for (const item of asArray(payload.gst_details)) {
    const record = asRecord(item);
    if (!record) {
      continue;
    }
    const gstin = cell(record.gstin);
    for (const filing of filingsForGstRecord(record)) {
      rows.push({
        gstin,
        return_type: cell(filing.return_type),
        financial_year: cell(filing.financial_year),
        tax_period: cell(filing.tax_period),
        filing_due_date: cell(filing.filing_due_date),
        date_of_filing: cell(filing.date_of_filing),
        status: cell(filing.status ?? filing.filing_timeliness),
      });
    }
  }
  for (const key of ['gst_annexure', 'gst_filing_annexure', 'gst_filing_details'] as const) {
    for (const item of asArray(payload[key])) {
      const record = asRecord(item);
      if (!record) {
        continue;
      }
      rows.push({
        gstin: cell(record.gstin),
        return_type: cell(record.return_type),
        financial_year: cell(record.financial_year),
        tax_period: cell(record.tax_period),
        filing_due_date: cell(record.filing_due_date),
        date_of_filing: cell(record.date_of_filing),
        status: cell(record.status ?? record.filing_timeliness),
      });
    }
  }
  return rows;
}