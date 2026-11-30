import { Module } from '@nestjs/common';
import { NoopSmsAdapter } from './noop-sms.adapter';
import { SMS_PORT } from './sms.port';

@Module({
  providers: [
    NoopSmsAdapter,
    {
      provide: SMS_PORT,
      useExisting: NoopSmsAdapter,
    },
  ],
  exports: [SMS_PORT],
})
export class SmsIntegrationModule {}
