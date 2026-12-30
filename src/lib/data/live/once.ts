const running = new Map<string, Promise<unknown>>();

/** Visitors who need the same thing at the same moment share one request, so it's paid for once. */
export function once<T>(name: string, task: () => Promise<T>): Promise<T> {
  const current = running.get(name) as Promise<T> | undefined;
  if (current) return current;
  const started = task().finally(() => running.delete(name));
  running.set(name, started);
  return started;
}
