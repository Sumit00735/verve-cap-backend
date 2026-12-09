import { createDecipheriv } from 'node:crypto';

export function unwrapProbePayload(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {};
  }
  const record = body as Record<string, unknown>;
  if (record.data && typeof record.data === 'object' && !Array.isArray(record.data)) {
    return record.data as Record<string, unknown>;
  }
  return record;
}

export function pickString(
  source: Record<string, unknown>,
  keys: string[],
): string | null {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return null;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function maybeDecryptProbeBody(
  raw: string,
  aesKey?: string,
  aesIv?: string,
): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {};
  }
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    if (!aesKey || !aesIv) {
      throw new Error('probe_body_not_json');
    }
  }

  const keyBuf = toAes16(aesKey);
  const ivBuf = toAes16(aesIv);
  const decipher = createDecipheriv('aes-128-cbc', keyBuf, ivBuf);
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(trimmed, 'base64')),
    decipher.final(),
  ]).toString('utf8');
  return JSON.parse(decrypted) as unknown;
}

export function decodePdfBase64(value: string): Buffer {
  return Buffer.from(value.replace(/\s/g, ''), 'base64');
}

function toAes16(value: string): Buffer {
  if (/^[0-9a-fA-F]{32}$/.test(value)) {
    return Buffer.from(value, 'hex');
  }
  return Buffer.from(value, 'utf8').subarray(0, 16);
}
