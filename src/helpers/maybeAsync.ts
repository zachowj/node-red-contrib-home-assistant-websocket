/**
 * A value, or a promise of it. Code that runs for every entity uses it, so that
 * it only waits when something is asynchronous.
 */
export type MaybeAsync<T> = T | Promise<T>;

export function isPromise<T = unknown>(value: unknown): value is Promise<T> {
    return typeof (value as Promise<T> | undefined)?.then === 'function';
}

export function andThen<T, R>(
    value: MaybeAsync<T>,
    next: (value: T) => MaybeAsync<R>,
): MaybeAsync<R> {
    return isPromise<T>(value) ? value.then(next) : next(value);
}

/** `fn` on each item, one at a time and in order. */
export function mapInOrder<T, R>(
    items: readonly T[],
    fn: (item: T) => MaybeAsync<R>,
    results: R[] = [],
): MaybeAsync<R[]> {
    for (let i = results.length; i < items.length; i++) {
        const result = fn(items[i]);
        if (isPromise<R>(result)) {
            return result.then((value) => {
                results.push(value);
                return mapInOrder(items, fn, results);
            });
        }
        results.push(result);
    }
    return results;
}
