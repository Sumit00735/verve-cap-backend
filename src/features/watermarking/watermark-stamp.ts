import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

export const WATERMARK_PDF = 'application/pdf';
export const WATERMARK_PNG = 'image/png';
export const WATERMARK_JPEG = 'image/jpeg';

const SUPPORTED = new Set([WATERMARK_PDF, WATERMARK_PNG, WATERMARK_JPEG]);

export function supportsWatermark(mimeType: string): boolean {
  return SUPPORTED.has(mimeType.trim().toLowerCase());
}

export function watermarkLabel(name: string, email: string, at: Date): string {
  const who = name.trim().length > 0 ? name.trim() : email;
  return `${who} · ${email} · ${at.toISOString()}`;
}

export function watermarkDayKey(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

export function watermarkStorageKey(params: {
  versionId: string;
  userId: string;
  kind: 'preview' | 'download';
  dayKey: string;
}): string {
  return `watermarks/${params.versionId}/${params.userId}/${params.kind}/${params.dayKey}.pdf`;
}

export async function stampDocument(params: {
  bytes: Buffer;
  mimeType: string;
  label: string;
  firstPageOnly: boolean;
}): Promise<Buffer> {
  const mime = params.mimeType.trim().toLowerCase();
  if (mime === WATERMARK_PNG || mime === WATERMARK_JPEG) {
    return stampImagePdf(params.bytes, mime, params.label);
  }
  if (mime === WATERMARK_PDF) {
    return stampPdf(params.bytes, params.label, params.firstPageOnly);
  }
  throw new Error('unsupported_watermark');
}

async function stampPdf(
  bytes: Buffer,
  label: string,
  firstPageOnly: boolean,
): Promise<Buffer> {
  const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pageCount = source.getPageCount();
  if (pageCount < 1) {
    throw new Error('unsupported_watermark');
  }
  const output = await PDFDocument.create();
  const indices = firstPageOnly
    ? [0]
    : source.getPageIndices();
  const copied = await output.copyPages(source, indices);
  for (const page of copied) {
    output.addPage(page);
  }
  await drawWatermark(output, label);
  return Buffer.from(await output.save());
}

async function stampImagePdf(
  bytes: Buffer,
  mime: string,
  label: string,
): Promise<Buffer> {
  const output = await PDFDocument.create();
  const image =
    mime === WATERMARK_PNG
      ? await output.embedPng(bytes)
      : await output.embedJpg(bytes);
  const page = output.addPage([image.width, image.height]);
  page.drawImage(image, {
    x: 0,
    y: 0,
    width: image.width,
    height: image.height,
  });
  await drawWatermark(output, label);
  return Buffer.from(await output.save());
}

async function drawWatermark(doc: PDFDocument, label: string): Promise<void> {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const clipped = label.slice(0, 180);
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    page.drawText(clipped, {
      x: 28,
      y: 18,
      size: 8,
      font,
      color: rgb(0.35, 0.35, 0.35),
      opacity: 0.65,
    });
    page.drawText(clipped, {
      x: Math.max(24, width * 0.12),
      y: height * 0.42,
      size: Math.min(16, Math.max(10, width / 28)),
      font,
      color: rgb(0.55, 0.55, 0.55),
      rotate: degrees(28),
      opacity: 0.32,
    });
  }
}
