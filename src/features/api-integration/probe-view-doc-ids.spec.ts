import {
  collectProbeDocIds,
  financialStatementDocIds,
  probeDocumentIdsForCatalog,
} from './probe-view';

describe('collectProbeDocIds', () => {
  it('finds doc ids nested in financial arrays', () => {
    const payload = {
      financials: [
        {
          financial_year: '2023',
          doc_id: '139/CIN/mca/AOC4/file.pdf',
        },
      ],
    };
    expect(collectProbeDocIds(payload.financials)).toEqual([
      '139/CIN/mca/AOC4/file.pdf',
    ]);
  });
});

describe('probeDocumentIdsForCatalog', () => {
  it('maps aoc4 to financial sections', () => {
    const payload = {
      financials: { doc_id: 'aoc4-id' },
      shareholdings_summary: [{ doc_id: 'mgt7-id' }],
    };
    expect(financialStatementDocIds(payload)).toEqual(['aoc4-id']);
    expect(probeDocumentIdsForCatalog(payload, 'mgt7')).toEqual(['mgt7-id']);
  });

  it('reads doc ids from nbfc and standalone financial arrays', () => {
    const payload = {
      nbfc_financials: [{ financial_year: '2024', doc_id: 'nbfc-aoc4' }],
      standalone_financials: [{ doc_id: 'standalone-aoc4' }],
    };
    expect(probeDocumentIdsForCatalog(payload, 'aoc4')).toEqual([
      'nbfc-aoc4',
      'standalone-aoc4',
    ]);
  });
});