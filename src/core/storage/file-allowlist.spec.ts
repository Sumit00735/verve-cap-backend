import {
  assertAllowedUpload,
  mimeMatchesMagic,
} from './file-allowlist';

describe('file-allowlist', () => {
  it('rejects oversized files', () => {
    expect(() =>
      assertAllowedUpload('application/pdf', 'a.pdf', 200, 100),
    ).toThrow('file_too_large');
  });

  it('accepts matching pdf extension', () => {
    expect(() =>
      assertAllowedUpload('application/pdf', 'report.pdf', 1000, 5000),
    ).not.toThrow();
  });

  it('detects pdf magic bytes', () => {
    const head = Buffer.from('%PDF-1.7');
    expect(mimeMatchesMagic('application/pdf', head)).toBe(true);
  });
});