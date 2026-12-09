import { createCipheriv } from 'node:crypto';
import { maybeDecryptProbeBody, unwrapProbePayload } from './probe-payload';

describe('Probe payload helpers', () => {
  it('unwraps a data envelope', () => {
    expect(unwrapProbePayload({ data: { cin: 'U1' } })).toEqual({ cin: 'U1' });
    expect(unwrapProbePayload({ cin: 'U1' })).toEqual({ cin: 'U1' });
  });

  it('parses plaintext JSON without AES', () => {
    expect(maybeDecryptProbeBody('{"ok":true}')).toEqual({ ok: true });
  });

  it('decrypts AES-128-CBC Base64 when keys are provided', () => {
    const key = '1234567890123456';
    const iv = '6543210987654321';
    const cipher = createCipheriv('aes-128-cbc', key, iv);
    const encrypted = Buffer.concat([
      cipher.update('{"ok":true}', 'utf8'),
      cipher.final(),
    ]).toString('base64');
    expect(maybeDecryptProbeBody(encrypted, key, iv)).toEqual({ ok: true });
  });
});
