export function shouldRequestComprehensiveUpdate(
  lastDetailsUpdated: string | null | undefined,
): boolean {
  return lastDetailsUpdated == null || lastDetailsUpdated.trim() === '';
}

export function shouldQueueProbeComprehensiveUpdate(
  lastDetailsUpdated: string | null | undefined,
  options: { sandbox: boolean },
): boolean {
  if (options.sandbox) {
    return false;
  }
  return shouldRequestComprehensiveUpdate(lastDetailsUpdated);
}

export function parseProbeDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

export const UPDATE_POLL_AFTER_MS = 2 * 60 * 60 * 1000;
