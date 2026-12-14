import { buildGstAnnexureTable, buildGstSummaryTable } from './probe-gst-flat';

describe('Probe GST flattening', () => {
  it('flattens gst summary without JSON blobs', () => {
    const table = buildGstSummaryTable({
      gst_details: [
        {
          gstin: '27AAA',
          state: 'Maharashtra',
          status: 'Active',
          filings: [
            {
              return_type: 'GSTR3B',
              date_of_filing: '2026-03-20',
              financial_year: '2025-2026',
              tax_period: 'February',
            },
          ],
        },
      ],
    });
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0].return_type).toBe('GSTR3B');
    expect(table.rows[0].latest_filing).toBe('2026-03-20');
    expect(table.rows[0].gstin).not.toContain('[');
  });

  it('expands annexure filings rows', () => {
    const table = buildGstAnnexureTable({
      gst_details: [
        {
          gstin: '07AAA',
          filings: [
            { return_type: 'GSTR1', status: 'Filed on Time', financial_year: '2025-2026' },
            { return_type: 'GSTR3B', status: 'Filed on Time', financial_year: '2025-2026' },
          ],
        },
      ],
    });
    expect(table.rows).toHaveLength(2);
  });
});