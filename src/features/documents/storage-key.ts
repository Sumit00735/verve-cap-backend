export function sanitizeFileName(fileName: string): string {
  const base = fileName.split(/[/\\]/).pop() ?? 'file';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, '_');
  return cleaned.length > 0 ? cleaned.slice(0, 180) : 'file';
}

export function buildStorageKey(params: {
  matterId: string;
  documentId: string;
  versionNo: number;
  fileName: string;
}): string {
  const safe = sanitizeFileName(params.fileName);
  return `matters/${params.matterId}/documents/${params.documentId}/v${params.versionNo}/${safe}`;
}