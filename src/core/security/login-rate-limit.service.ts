import { Injectable } from '@nestjs/common';
import { AppException } from '../errors/app.exception';
import { RedisService } from '../redis/redis.service';

const WINDOW_SECONDS = 15 * 60;
const MAX_PER_EMAIL = 10;
const MAX_PER_IP = 40;

@Injectable()
export class LoginRateLimitService {
  constructor(private readonly redis: RedisService) {}

  async assertAllowed(ip: string, email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const [emailFailures, ipFailures] = await Promise.all([
      this.redis.getCounter(`login:fail:email:${normalizedEmail}`),
      this.redis.getCounter(`login:fail:ip:${ip}`),
    ]);

    if (emailFailures >= MAX_PER_EMAIL || ipFailures >= MAX_PER_IP) {
      throw new AppException(
        'rate_limited',
        'Too many sign-in attempts. Try again later.',
        429,
      );
    }
  }

  async recordFailure(ip: string, email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    await Promise.all([
      this.redis.incrWithExpiry(
        `login:fail:email:${normalizedEmail}`,
        WINDOW_SECONDS,
      ),
      this.redis.incrWithExpiry(`login:fail:ip:${ip}`, WINDOW_SECONDS),
    ]);
  }

  async clearFailures(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    await this.redis.del(`login:fail:email:${normalizedEmail}`);
  }
}