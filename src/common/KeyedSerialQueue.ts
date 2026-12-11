/**
 * Runs async tasks one at a time per key, in the order they were added.
 * Tasks with different keys run independently.
 */
export default class KeyedSerialQueue<K = string> {
    #queues = new Map<K, Promise<void>>();

    /**
     * Number of keys that still have a pending task.
     */
    get size(): number {
        return this.#queues.size;
    }

    /**
     * Queue a task behind the earlier tasks with the same key.
     * The returned promise settles with this task's own result or error.
     * A failed task doesn't stop later tasks with the same key.
     */
    enqueue(key: K, task: () => Promise<void>): Promise<void> {
        const previous = this.#queues.get(key) ?? Promise.resolve();
        const result = previous.then(task);
        const settled = result.catch(() => undefined);
        this.#queues.set(key, settled);
        settled.then(() => {
            // Only remove the key if no newer task was queued behind this one
            if (this.#queues.get(key) === settled) {
                this.#queues.delete(key);
            }
        });

        return result;
    }
}
