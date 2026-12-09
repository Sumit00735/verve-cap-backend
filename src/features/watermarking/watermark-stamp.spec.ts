import { PDFDocument } from 'pdf-lib';
import {
  stampDocument,
  supportsWatermark,
  watermarkDayKey,
  watermarkLabel,
  watermarkStorageKey,
} from './watermark-stamp';

describe('watermark stamp', () => {
  it('supports pdf and raster images only', () => {
    expect(supportsWatermark('application/pdf')).toBe(true);
    expect(supportsWatermark('image/png')).toBe(true);
    expect(supportsWatermark('image/jpeg')).toBe(true);
    expect(supportsWatermark('application/zip')).toBe(false);
  });

  it('builds a label with name, email, and timestamp', () => {
    const at = new Date('2026-12-09T12:00:00.000Z');
    expect(watermarkLabel('Ada', 'ada@example.com', at)).toBe(
      'Ada · ada@example.com · 2026-12-09T12:00:00.000Z',
    );
  });

  it('keys cache objects by IST calendar day', () => {
    expect(watermarkDayKey(new Date('2026-12-09T18:30:00.000Z'))).toBe(
      '2026-12-10',
    );
    expect(
      watermarkStorageKey({
        versionId: 'v1',
        userId: 'u1',
        kind: 'preview',
        dayKey: '2026-12-10',
      }),
    ).toBe('watermarks/v1/u1/preview/2026-12-10.pdf');
  });

  it('stamps a one-page PDF and keeps a single page for preview', async () => {
    const source = await PDFDocument.create();
    source.addPage([400, 600]);
    source.addPage([400, 600]);
    const bytes = Buffer.from(await source.save());
    const stamped = await stampDocument({
      bytes,
      mimeType: 'application/pdf',
      label: 'Investor · user@example.com · 2026-12-09T12:00:00.000Z',
      firstPageOnly: true,
    });
    const preview = await PDFDocument.load(stamped);
    expect(preview.getPageCount()).toBe(1);
    const full = await stampDocument({
      bytes,
      mimeType: 'application/pdf',
      label: 'Investor · user@example.com · 2026-12-09T12:00:00.000Z',
      firstPageOnly: false,
    });
    expect((await PDFDocument.load(full)).getPageCount()).toBe(2);
  });
});
