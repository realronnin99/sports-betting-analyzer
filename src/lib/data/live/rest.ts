/** How long a source that just failed is left alone. */
const REST_MS = 60_000;
const failures = new Map<string, { until: number; error: unknown }>();

/**
 * Runs the task, unless it failed within the last minute: then it fails the
 * same way at once. Otherwise every page view would wait for, and pester, a
 * source that's down.
 */
export async function restAfterFailure<T>(name: string, task: () => Promise<T>): Promise<T> {
  const last = failures.get(name);
  if (last && Date.now() < last.until) throw last.error;
  try {
    const result = await task();
    failures.delete(name);
    return result;
  } catch (error) {
    failures.set(name, { until: Date.now() + REST_MS, error });
    throw error;
  }
}

/** For tests. */
export const forgetFailures = () => failures.clear();
