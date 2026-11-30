import type { OutgoingSms } from './sms.types';

export const SMS_PORT = Symbol('SMS_PORT');

export interface SmsPort {
  send(message: OutgoingSms): Promise<void>;
}
