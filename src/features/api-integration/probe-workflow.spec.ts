import {
  shouldQueueProbeComprehensiveUpdate,
  shouldRequestComprehensiveUpdate,
  parseProbeDate,
} from './probe-workflow';
import { extractLastDetailsUpdated } from './probe-view';

describe('Probe comprehensive update workflow', () => {
  it('requests an update only when last_details_updated is null or empty', () => {
    expect(shouldRequestComprehensiveUpdate(null)).toBe(true);
    expect(shouldRequestComprehensiveUpdate(undefined)).toBe(true);
    expect(shouldRequestComprehensiveUpdate('')).toBe(true);
    expect(shouldRequestComprehensiveUpdate('2024-01-01')).toBe(false);
  });

  it('does not queue comprehensive update on sandbox', () => {
    expect(
      shouldQueueProbeComprehensiveUpdate(null, { sandbox: true }),
    ).toBe(false);
    expect(
      shouldQueueProbeComprehensiveUpdate(null, { sandbox: false }),
    ).toBe(true);
  });

  it('reads last_details_updated from data_status', () => {
    expect(
      extractLastDetailsUpdated({
        data_status: { last_details_updated: '2024-06-01' },
      }),
    ).toBe('2024-06-01');
    expect(extractLastDetailsUpdated({ last_details_updated: null as unknown as string })).toBe(
      null,
    );
  });

  it('parses Probe dates', () => {
    expect(parseProbeDate('2024-01-02T00:00:00.000Z')?.toISOString()).toBe(
      '2024-01-02T00:00:00.000Z',
    );
    expect(parseProbeDate('not-a-date')).toBeNull();
  });
});
