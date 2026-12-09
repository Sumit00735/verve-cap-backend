import { Injectable } from '@nestjs/common';
import { RedisService } from '../../core/redis/redis.service';

const TTL_SECONDS = 24 * 60 * 60;

@Injectable()
export class ProbeCacheService {
  constructor(private readonly redis: RedisService) {}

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
    endpoint: string,
    entityType: string,
    id: string,
    value: unknown,
  ): Promise<void> {
    try {
      await this.redis.setWithExpiry(
        this.key(endpoint, entityType, id),
        JSON.stringify(value),
        TTL_SECONDS,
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
