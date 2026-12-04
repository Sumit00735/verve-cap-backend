const MIME_TO_EXT: Record<string, string[]> = {
  'application/pdf': ['pdf'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [
    'docx',
  ],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': [
    'xlsx',
  ],
};

export const ALLOWED_UPLOAD_MIMES = Object.keys(MIME_TO_EXT);

export function assertAllowedUpload(
  mimeType: string,
  fileName: string,
  sizeBytes: number,
  maxBytes: number,
): void {
  if (sizeBytes > maxBytes) {
    throw new Error('file_too_large');
  }
  const normalizedMime = mimeType.trim().toLowerCase();
  const extensions = MIME_TO_EXT[normalizedMime];
  if (!extensions) {
    throw new Error('mime_not_allowed');
  }
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (!extensions.includes(ext)) {
    throw new Error('extension_mismatch');
  }
}

export function mimeMatchesMagic(mimeType: string, head: Buffer): boolean {
  const normalized = mimeType.trim().toLowerCase();
  if (normalized === 'application/pdf') {
    return head.subarray(0, 4).toString('utf8') === '%PDF';
  }
  if (normalized === 'image/png') {
    return head.length >= 8 && head[0] === 0x89 && head[1] === 0x50;
  }
  if (normalized === 'image/jpeg') {
    return head.length >= 3 && head[0] === 0xff && head[1] === 0xd8;
  }
  if (
    normalized ===
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return (
      head.length >= 2 && head[0] === 0x50 && head[1] === 0x4b
    );
  }
  if (
    normalized ===
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    return (
      head.length >= 2 && head[0] === 0x50 && head[1] === 0x4b
    );
  }
  return false;
}