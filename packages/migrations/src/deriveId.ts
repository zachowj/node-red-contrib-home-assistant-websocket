// The ids a converted node must not get
export type TakenIds = Pick<Set<string>, 'has'>;

// 16 hex characters, the shape of a Node-RED id. The same old id always gives
// the same new one, so that importing a second upgrade doesn't add nodes.
export function deriveId(oldId: string, taken: TakenIds): string {
    for (let salt = 0; ; salt++) {
        let a = 0x811c9dc5;
        let b = 0x01000193;
        for (const c of `${oldId}:${salt}`) {
            a = Math.imul(a ^ c.charCodeAt(0), 0x01000193) >>> 0;
            b = Math.imul(b ^ c.charCodeAt(0), 0x85ebca6b) >>> 0;
        }
        const id =
            a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
        if (!taken.has(id)) return id;
    }
}
