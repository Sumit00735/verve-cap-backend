import { ProbeCacheService } from './probe-cache.service';

describe('ProbeCacheService', () => {
  it('returns the stored payload on a second get without a second write', async () => {
    let writes = 0;
    const redis = {
      async get(key: string) {
        return store.get(key) ?? null;
      },
      async setWithExpiry(key: string, value: string) {
        writes += 1;
        store.set(key, value);
      },
      async del(key: string) {
        store.delete(key);
      },
    };
    const store = new Map<string, string>();
    const config = {
      env: { PROBE_CACHE_TTL_HOURS: 24 },
    };
    const cache = new ProbeCacheService(redis as never, config as never);
    await cache.setJson(
      'COMPREHENSIVE' as never,
      'COMPANY',
      'U123',
      { cin: 'U123' },
    );
    const first = await cache.getJson<{ cin: string }>('COMPREHENSIVE', 'COMPANY', 'U123');
    const second = await cache.getJson<{ cin: string }>('COMPREHENSIVE', 'COMPANY', 'U123');
    expect(first).toEqual({ cin: 'U123' });
    expect(second).toEqual({ cin: 'U123' });
    expect(writes).toBe(1);
  });
});
