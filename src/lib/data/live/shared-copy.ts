import { unstable_cache } from "next/cache";

/**
 * Next names a saved copy after the function's compiled source, which differs
 * between pages and API routes and between releases. Each would then pay for
 * its own download. A fixed source leaves `name` and the arguments to decide.
 */
export const withFixedSource = <A extends unknown[], T>(task: (...args: A) => Promise<T>): ((...args: A) => Promise<T>) =>
  Object.assign((...args: A) => task(...args), { toString: () => "shared-copy" });

/** Saves results for every visitor, page and route. Change `name` whenever the shape of the result changes. */
export const sharedCopy = <A extends unknown[], T>(name: string, seconds: number, task: (...args: A) => Promise<T>) =>
  unstable_cache(withFixedSource(task), [name], { revalidate: seconds });
