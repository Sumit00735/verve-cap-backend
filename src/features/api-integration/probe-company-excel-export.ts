import ExcelJS from 'exceljs';
import { asArray, asRecord, pickString } from '../../integrations/probe/probe-payload';
import {
  PROBE_COMPANY_WORKBOOK_SHEETS,
  buildProbeCompanyWorkbookSections,
} from './probe-company-workbook';
import { buildGstSummaryTable, gstAnnexureRowRecords } from './probe-gst-flat';

function cell(value: unknown): string | number {
  if (value == null || value === '') {
    return '';
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  if (typeof value === 'string') {
    return value;
  }
  return String(value);
}

function worksheetTitle(title: string): string {
  return title.replace(/[*?:/\\[\]]/g, '').slice(0, 31);
}

function firstArray(payload: Record<string, unknown>, keys: string[]): unknown[] {
  for (const key of keys) {
    const array = asArray(payload[key]);
    if (array.length > 0) {
      return array;
    }
  }
  return [];
}

function addRows(sheet: ExcelJS.Worksheet, rows: (string | number)[][]): void {
  for (const row of rows) {
    sheet.addRow(row);
  }
}

function rowsFromSectionTable(
  columns: { key: string; label: string }[],
  rows: Record<string, string>[],
): (string | number)[][] {
  if (rows.length === 0) {
    return [];
  }
  const out: (string | number)[][] = [columns.map((col) => col.label)];
  for (const row of rows) {
    out.push(columns.map((col) => cell(row[col.key])));
  }
  return out;
}

function rowsFromFields(
  fields: { label: string; value: string }[],
): (string | number)[][] {
  return fields.map((field) => [field.label, field.value]);
}

function gstSummaryRows(payload: Record<string, unknown>): (string | number)[][] {
  const table = buildGstSummaryTable(payload);
  return rowsFromSectionTable(table.columns, table.rows);
}

function gstAnnexureRows(payload: Record<string, unknown>): (string | number)[][] {
  const header = [
    'GSTIN',
    'RETURN TYPE',
    'FINANCIAL YEAR',
    'TAX PERIOD',
    'FILING DUE DATE',
    'DATE OF FILING',
    'STATUS',
  ];
  const rows: (string | number)[][] = [header];
  for (const record of gstAnnexureRowRecords(payload)) {
    rows.push([
      cell(record.gstin),
      cell(record.return_type),
      cell(record.financial_year),
      cell(record.tax_period),
      cell(record.filing_due_date),
      cell(record.date_of_filing),
      cell(record.status),
    ]);
  }
  const annex = firstArray(payload, [
    'gst_annexure',
    'gst_filing_annexure',
    'gst_filing_details',
  ]);
  for (const item of annex) {
    const record = asRecord(item);
    if (!record) {
      continue;
    }
    rows.push([
      cell(record.gstin),
      cell(record.return_type),
      cell(record.financial_year),
      cell(record.tax_period),
      cell(record.filing_due_date),
      cell(record.date_of_filing),
      cell(record.status ?? record.filing_timeliness),
    ]);
  }
  return rows;
}

function epfoAnnexureRows(payload: Record<string, unknown>): (string | number)[][] {
  const header = [
    'WORKING STATUS',
    'ESTABLISHMENT ID',
    'ESTABLISHMENT NAME',
    'WAGE MONTH',
    'TRRN',
    'NO. OF EMPLOYEES',
    'AMOUNT (Rs. Lakh)',
    'DATE OF CREDIT',
    'PAYMENT DUE DATE',
    'STATUS',
  ];
  const rows: (string | number)[][] = [header];
  const annex = firstArray(payload, [
    'epfo_annexure',
    'epfo_filing_annexure',
    'epfo_filing_details',
  ]);
  for (const item of annex) {
    const record = asRecord(item);
    if (!record) {
      continue;
    }
    rows.push([
      cell(record.working_status),
      cell(record.establishment_id),
      cell(record.establishment_name),
      cell(record.wage_month),
      cell(record.trrn),
      cell(record.number_of_employees ?? record.no_of_employees),
      cell(record.amount),
      cell(record.date_of_credit),
      cell(record.payment_due_date),
      cell(record.status),
    ]);
  }
  for (const est of firstArray(payload, ['epfo_establishments', 'epfo'])) {
    const record = asRecord(est);
    if (!record) {
      continue;
    }
    for (const filing of asArray(record.filing_details ?? record.filings)) {
      const fr = asRecord(filing);
      if (!fr) {
        continue;
      }
      rows.push([
        cell(record.working_status),
        cell(record.establishment_id),
        cell(record.establishment_name),
        cell(fr.wage_month),
        cell(fr.trrn),
        cell(fr.number_of_employees ?? fr.no_of_employees),
        cell(fr.amount),
        cell(fr.date_of_credit),
        cell(fr.payment_due_date),
        cell(fr.status),
      ]);
    }
  }
  return rows;
}

function customRowsForSheet(
  sheetId: string,
  payload: Record<string, unknown>,
): (string | number)[][] | null {
  switch (sheetId) {
    case 'gst':
      return gstSummaryRows(payload);
    case 'annexure-gst':
      return gstAnnexureRows(payload);
    case 'annexure-epfo-establishments':
      return epfoAnnexureRows(payload);
    default:
      return null;
  }
}

function exportFileStem(payload: Record<string, unknown>, identifier: string): string {
  const company = asRecord(payload.company) ?? payload;
  const legalName =
    pickString(company, ['legal_name', 'legalName']) ?? identifier;
  const safe = legalName.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_');
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `CompanyProfile_${safe || identifier}_${stamp}`;
}

export async function buildCompanyProbeExcelBuffer(
  payload: Record<string, unknown>,
  identifier: string,
): Promise<{ buffer: Buffer; fileName: string }> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'DealDesk';
  workbook.created = new Date();
  const sections = buildProbeCompanyWorkbookSections(payload);
  const sectionById = new Map(sections.map((section) => [section.id, section]));

  for (const sheetMeta of PROBE_COMPANY_WORKBOOK_SHEETS) {
    const sheet = workbook.addWorksheet(worksheetTitle(sheetMeta.title));
    const custom = customRowsForSheet(sheetMeta.id, payload);
    if (custom && custom.length > 0) {
      addRows(sheet, custom);
      continue;
    }
    const section = sectionById.get(sheetMeta.id);
    if (!section) {
      sheet.addRow(['No data in this section yet.']);
      continue;
    }
    if (section.fields && section.fields.length > 0) {
      addRows(sheet, rowsFromFields(section.fields));
      continue;
    }
    if (section.table && section.table.rows.length > 0) {
      addRows(sheet, rowsFromSectionTable(section.table.columns, section.table.rows));
      continue;
    }
    sheet.addRow(['No data in this section yet.']);
  }

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  return {
    buffer,
    fileName: `${exportFileStem(payload, identifier)}.xlsx`,
  };
}