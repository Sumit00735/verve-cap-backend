import { probeDocumentStorageKey } from './probe-document-storage';

describe('probeDocumentStorageKey', () => {
  it('hashes doc ids with slashes into a flat key', () => {
    const docId =
      '139/CIN/mca/AnnualReturnsEform/9a194c72cb6a920357b743927236fa6cv1.pdf';
    const key = probeDocumentStorageKey('COMPANY', 'U123', 'aoc4', docId);
    expect(key).toMatch(/^probe\/docs\/COMPANY\/U123\/aoc4\/[a-f0-9]{32}\.pdf$/);
    expect(probeDocumentStorageKey('COMPANY', 'U123', 'aoc4', docId)).toBe(key);
  });
});