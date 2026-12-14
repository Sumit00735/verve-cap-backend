import { probeEntityIdentifierQuery } from './probe-entity-query';

describe('probeEntityIdentifierQuery', () => {
  it('uses CIN for companies', () => {
    expect(probeEntityIdentifierQuery('COMPANY')).toEqual({
      identifier_type: 'CIN',
    });
  });

  it('uses LLPIN for LLPs', () => {
    expect(probeEntityIdentifierQuery('LLP')).toEqual({
      identifier_type: 'LLPIN',
    });
  });

  it('uses PAN for P&P', () => {
    expect(probeEntityIdentifierQuery('PNP')).toEqual({
      identifier_type: 'PAN',
    });
  });
});