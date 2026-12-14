import { createHash } from 'node:crypto';
import type { ProbeEntityKind } from '../../integrations/probe/probe.types';

export function probeDocumentStorageKey(
  kind: ProbeEntityKind,
  identifier: string,
  docType: string,
  docId?: string,
): string {
  const safeType = docType.replace(/[^a-z0-9_-]/gi, '').slice(0, 40) || 'document';
  if (!docId) {
    return `probe/docs/${kind}/${identifier}/${safeType}.pdf`;
  }
  const digest = createHash('sha256').update(docId).digest('hex').slice(0, 32);
  return `probe/docs/${kind}/${identifier}/${safeType}/${digest}.pdf`;
}

export function probeDocumentFileName(
  identifier: string,
  docType: string,
): string {
  const safe = docType.replace(/[^a-z0-9_-]/gi, '').slice(0, 40) || 'document';
  return `${identifier}-${safe}.pdf`;
}