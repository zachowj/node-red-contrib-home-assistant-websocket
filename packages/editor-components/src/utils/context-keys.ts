/**
 * Key names of flow and global context, for completion. Node-RED exposes no
 * function for this, so it asks the admin API as Node-RED's own typedInput
 * does, through the editor's jQuery, which adds the login token.
 */
import { getRed } from './red.js';

interface KeysResponse {
    [store: string]: { keys?: { key: string }[] } | undefined;
}

type GetJSON = (url: string) => PromiseLike<KeysResponse>;

const IDENTIFIER = /^[a-zA-Z_$][0-9a-zA-Z_$]*$/;

function getJSON(): GetJSON | undefined {
    const jQuery = (window as { jQuery?: { getJSON?: GetJSON } }).jQuery;
    return jQuery?.getJSON?.bind(jQuery);
}

export function canListContextKeys(): boolean {
    return getJSON() !== undefined;
}

/** `flow` context belongs to the flow of the node being edited. */
function scopePath(scope: 'flow' | 'global'): string | undefined {
    if (scope === 'global') return scope;
    const flow = getRed()?.editor?.getEditStack?.().at(-1)?.z;
    return flow ? `${scope}/${encodeURIComponent(flow)}` : undefined;
}

/**
 * The keys that may complete `text`: those beside what is being typed, and,
 * once `text` names one of them, those inside it. Empty if they can't be read.
 */
export async function getContextKeys(
    scope: 'flow' | 'global',
    store: string,
    text: string,
): Promise<string[]> {
    const request = getJSON();
    const path = scopePath(scope);
    if (!request || !path) return [];

    const inside = async (parent: string): Promise<string[]> => {
        try {
            const data = await request(
                `context/${path}/${encodeURIComponent(parent)}?store=${encodeURIComponent(store)}&keysOnly`,
            );
            return (data[store]?.keys ?? []).map(({ key }) => {
                if (!IDENTIFIER.test(key)) {
                    return `${parent}["${key.replace(/"/g, '\\"')}"]`;
                }
                return parent ? `${parent}.${key}` : key;
            });
        } catch {
            // a partly typed key, or no permission to read context
            return [];
        }
    };

    const keys = await inside(text.split('.').slice(0, -1).join('.'));
    return keys.includes(text) ? [...keys, ...(await inside(text))] : keys;
}
