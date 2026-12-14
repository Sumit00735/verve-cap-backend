import { Injectable } from '@nestjs/common';
import { ProbeEndpointKey } from '@prisma/client';
import { AppConfigService } from '../../core/config/config.service';
import { RedisService } from '../../core/redis/redis.service';
import { probeEndpointTtlMs } from './probe-cache-policy';

@Injectable()
export class ProbeCacheService {
  constructor(
    private readonly redis: RedisService,
    private readonly config: AppConfigService,
  ) {}

  key(endpoint: string, entityType: string, id: string): string {
    return `probe:${endpoint}:${entityType}:${id.toUpperCase()}`;
  }

  async getJson<T>(
    endpoint: string,
    entityType: string,
    id: string,
  ): Promise<T | null> {
    try {
      const raw = await this.redis.get(this.key(endpoint, entityType, id));
      if (!raw) {
        return null;
      }
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson(
    endpoint: ProbeEndpointKey,
    entityType: string,
    id: string,
    value: unknown,
  ): Promise<void> {
    try {
      const ttlSeconds = Math.floor(
        probeEndpointTtlMs(endpoint, this.config.env.PROBE_CACHE_TTL_HOURS) /
          1000,
      );
      await this.redis.setWithExpiry(
        this.key(endpoint, entityType, id),
        JSON.stringify(value),
        ttlSeconds,
      );
    } catch {
      return;
    }
  }

  async invalidate(
    endpoint: string,
    entityType: string,
    id: string,
  ): Promise<void> {
    try {
      await this.redis.del(this.key(endpoint, entityType, id));
    } catch {
      return;
    }
  }
}
