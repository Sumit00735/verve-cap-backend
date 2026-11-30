import { Injectable } from '@nestjs/common';
import type { SmsPort } from './sms.port';
import type { OutgoingSms } from './sms.types';

@Injectable()
export class NoopSmsAdapter implements SmsPort {
  async send(message: OutgoingSms): Promise<void> {
    void message;
  }
}
