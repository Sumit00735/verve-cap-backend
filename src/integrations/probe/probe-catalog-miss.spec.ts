import { AppException } from '../../core/errors/app.exception';
import {
  isProbeEntityCatalogMiss,
  probeCatalogMissMessage,
  probeSandboxRequestMissMessage,
} from './probe-catalog-miss';

describe('probeCatalogMissMessage', () => {
  it('detects sandbox catalog wording', () => {
    expect(
      probeCatalogMissMessage(
        'This identifier is not available in the Probe sandbox or catalog',
      ),
    ).toBe(true);
  });

  it('ignores unrelated errors', () => {
    expect(probeCatalogMissMessage('Invalid filter parameter')).toBe(false);
  });

  it('detects sandbox unsupported parameter wording', () => {
    expect(
      probeSandboxRequestMissMessage(
        'Unsupported parameter(s) passed to the Sandbox API',
      ),
    ).toBe(true);
  });
});

describe('isProbeEntityCatalogMiss', () => {
  it('accepts probe_entity_unavailable', () => {
    expect(
      isProbeEntityCatalogMiss(
        new AppException('probe_entity_unavailable', 'missing', 404),
      ),
    ).toBe(true);
  });
});