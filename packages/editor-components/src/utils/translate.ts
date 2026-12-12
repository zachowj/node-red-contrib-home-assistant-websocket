import { getRed } from './red.js';

const NAMESPACE = 'node-red-contrib-home-assistant-websocket/all';
const MISSING = '\u0000__editor_components_missing__\u0000';

/**
 * Lib keys that have an equivalent Node-RED core key, with its namespace. The
 * editor language's core translation is used when we have none of our own for
 * that language.
 */
export const CORE_KEY_MAP = {
    // Not `menu.label.add`, which reads "add new flow" in Japanese.
    'common.add': 'editor:editor.configAdd',
    'common.cancel': 'editor:common.label.cancel',
    'common.done': 'editor:common.label.done',
    'common.remove': 'editor:common.label.delete',
    'picker.copy': 'editor:clipboard.export.copy',
    'picker.empty': 'editor:search.empty',
} as const satisfies Record<string, string>;

type Args = Record<string, string | number>;

/**
 * One `RED._` lookup with no language fallback, so a miss is undefined.
 * `lng` defaults to the editor language.
 */
function lookup(id: string, args?: Args, lng?: string): string | undefined {
    const underscore = getRed()?._;
    if (typeof underscore !== 'function') return undefined;
    const result = underscore(id, {
        ...args,
        ...(lng && { lng }),
        // Not `false`: the i18next in Node-RED 3.1.1 ignores it.
        fallbackLng: [],
        defaultValue: MISSING,
    });
    return typeof result === 'string' && result !== MISSING
        ? result
        : undefined;
}

/**
 * Translate lib chrome: our key in the editor language, then the mapped
 * Node-RED core key in that language, then our key in en-US. Returns the key
 * when nothing resolves or RED is absent. Strings are plain text.
 *
 * Node-RED fills the gaps of a locale file we ship with en-US, and core does
 * the same for its own, so a string equal to the en-US one counts as
 * untranslated.
 */
export function t(key: string, args?: Args): string {
    const ourKey = `${NAMESPACE}:editor-components.${key}`;
    const ours = lookup(ourKey, args);
    const english = lookup(ourKey, args, 'en-US');
    if (ours !== undefined && ours !== english) return ours;

    const coreKey = (CORE_KEY_MAP as Record<string, string>)[key];
    if (coreKey) {
        const core = lookup(coreKey, args);
        if (core !== undefined && core !== lookup(coreKey, args, 'en-US')) {
            return core;
        }
    }

    return ours ?? english ?? key;
}
