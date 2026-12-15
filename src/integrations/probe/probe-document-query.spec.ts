import {
  probeReferenceDocumentByIdQuery,
  probeReferenceDocumentQuery,
  probeReferenceDocumentTypeParam,
} from './probe-document-query';

describe('probeReferenceDocumentTypeParam', () => {
  it('maps incorporation document codes', () => {
    expect(probeReferenceDocumentTypeParam('aoa')).toBe('AOA');
    expect(probeReferenceDocumentTypeParam('inc20a')).toBe('INC_20A');
  });
});

describe('probeReferenceDocumentQuery', () => {
  it('includes identifier_type and document_type for companies', () => {
    expect(probeReferenceDocumentQuery('COMPANY', 'aoa')).toEqual({
      identifier_type: 'CIN',
      document_type: 'AOA',
    });
  });
});

describe('probeReferenceDocumentByIdQuery', () => {
  it('uses doc-id per Probe portal v1.3', () => {
    expect(probeReferenceDocumentByIdQuery('COMPANY', '139/foo.pdf')).toEqual({
      identifier_type: 'CIN',
      'doc-id': '139/foo.pdf',
    });
    expect(probeReferenceDocumentByIdQuery('COMPANY', '139/foo.pdf', 'aoc4')).toEqual({
      identifier_type: 'CIN',
      'doc-id': '139/foo.pdf',
      document_type: 'AOC_4',
    });
  });
});