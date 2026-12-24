// Both library keys are shared across tabs. Hold one origin-scoped lock for the
// synchronous read/check/write, never for playback or a user interaction.
export async function libraryWrite<T>(operation: () => T): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request('flowforge-demo-library', () => operation());
  }
  // In non-secure contexts without Web Locks the revision check still catches stale saves.
  return operation();
}
