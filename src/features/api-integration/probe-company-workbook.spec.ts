import {
  PROBE_COMPANY_WORKBOOK_SHEETS,
  buildProbeCompanyWorkbookSections,
} from './probe-company-workbook';

describe('Probe company workbook tabs', () => {
  it('returns every sheet in Probe export order with exact titles', () => {
    const sections = buildProbeCompanyWorkbookSections({
      company: { legal_name: 'ACETECH', cin: 'U47912MH2024PLC419702' },
      authorized_signatories: [{ name: 'Jane', din: '123' }],
      open_charges: [{ id: '1', holder_name: 'Bank' }],
    });
    expect(sections).toHaveLength(PROBE_COMPANY_WORKBOOK_SHEETS.length);
    sections.forEach((section, index) => {
      expect(section.id).toBe(PROBE_COMPANY_WORKBOOK_SHEETS[index].id);
      expect(section.title).toBe(PROBE_COMPANY_WORKBOOK_SHEETS[index].title);
    });
  });

  it('keeps empty tabs when comprehensive fields are missing', () => {
    const peer = buildProbeCompanyWorkbookSections({}).find((s) => s.id === 'peer-comparison');
    expect(peer?.title).toBe('Peer Comparison');
    expect(peer?.fields?.length ?? 0).toBe(0);
    expect(peer?.table?.rows.length ?? 0).toBe(0);
  });
});