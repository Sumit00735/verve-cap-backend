import { parseProbeSearchHits, probeNameSearchQuery } from './probe-search';

describe('probe search helpers', () => {
  it('builds nameStartsWith filters query', () => {
    expect(probeNameSearchQuery('Wipro')).toEqual({
      filters:
        '{"nameStartsWith":"Wipro","entityType":["company","llp"]}',
      limit: '25',
    });
  });

  it('parses entities envelope', () => {
    const hits = parseProbeSearchHits({
      entities: {
        companies: [{ cin: 'U12345AB1234PLC123456', legal_name: 'WIPRO LIMITED' }],
        llps: [{ llpin: 'AAA-1234', legal_name: 'SAMPLE LLP' }],
      },
    });
    expect(hits).toHaveLength(2);
    expect(hits[0]?.identifier).toBe('U12345AB1234PLC123456');
  });

  it('parses root-level companies list', () => {
    const hits = parseProbeSearchHits({
      companies: [{ CIN: 'U99999XX9999PLC999999', legalName: 'ACME LIMITED' }],
    });
    expect(hits).toHaveLength(1);
    expect(hits[0]?.legalName).toBe('ACME LIMITED');
  });
});