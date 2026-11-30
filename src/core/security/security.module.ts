import { Global, Module } from '@nestjs/common';
import { LoginRateLimitService } from './login-rate-limit.service';

@Global()
@Module({
  providers: [LoginRateLimitService],
  exports: [LoginRateLimitService],
})
export class SecurityModule {}