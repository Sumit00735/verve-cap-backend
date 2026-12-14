import { AppException } from '../../core/errors/app.exception';

export function probeCatalogMissMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('not available in the probe') ||
    normalized.includes('not in the probe catalog') ||
    normalized.includes('identifier is not available') ||
    (normalized.includes('sandbox') && normalized.includes('catalog')) ||
    normalized.includes('entity not found')
  );
}

export function probeSandboxRequestMissMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('unsupported parameter') &&
    normalized.includes('sandbox')
  );
}

export function isProbeEnvironmentEntityMiss(error: unknown): boolean {
  if (!(error instanceof AppException)) {
    return false;
  }
  if (error.code === 'probe_entity_unavailable') {
    return true;
  }
  return (
    probeCatalogMissMessage(error.message) ||
    probeSandboxRequestMissMessage(error.message)
  );
}

export function isProbeEntityCatalogMiss(error: unknown): boolean {
  return isProbeEnvironmentEntityMiss(error);
}