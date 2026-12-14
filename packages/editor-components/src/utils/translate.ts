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
    'conditions.cast.boolean': 'editor:typedInput.type.bool',
    'conditions.cast.number': 'editor:typedInput.type.num',
    'conditions.cast.raw': 'editor:editor.inputs.none',
    'conditions.cast.string': 'editor:typedInput.type.str',
    'conditions.field.property': 'node-red:common.label.property',
    'conditions.field.value': 'editor:editor.select.value',
    // the switch node's rules
    'conditions.operator.between': 'node-red:switch.rules.btwn',
    'conditions.operator.contains': 'node-red:switch.rules.cont',
    'conditions.operator.is_false': 'node-red:switch.rules.false',
    'conditions.operator.is_true': 'node-red:switch.rules.true',
    'conditions.operator.regex': 'node-red:switch.rules.regex',
    'conditions.removeValue': 'editor:common.label.delete',
    // No core string reads just "Cut", "Paste" or "More options"
    'menu.copy': 'editor:clipboard.export.copy',
    'menu.delete': 'editor:common.label.delete',
    'menu.duplicate': 'editor:jsonEditor.duplicate',
    // The column label of a select node's options
    'outputProperties.value': 'editor:editor.select.value',
    'picker.copy': 'editor:clipboard.export.copy',
    'picker.empty': 'editor:search.empty',
    'targets.noMatches': 'editor:search.empty',
    // Node-RED 5 only; 3.1.1 falls back to our en-US
    'typedInput.editCredential': 'editor:typedInput.editPassword',
    'typedInput.date.ms': 'editor:typedInput.date.format.timestamp',
    'typedInput.date.object': 'editor:typedInput.date.format.object',
    'typedInput.type.str': 'editor:typedInput.type.str',
    'typedInput.type.num': 'editor:typedInput.type.num',
    'typedInput.type.bool': 'editor:typedInput.type.bool',
    'typedInput.type.json': 'editor:typedInput.type.json',
    'typedInput.type.re': 'editor:typedInput.type.re',
    'typedInput.type.date': 'editor:typedInput.type.date',
    'typedInput.type.jsonata': 'editor:typedInput.type.jsonata',
    'typedInput.type.bin': 'editor:typedInput.type.bin',
    'typedInput.type.env': 'editor:typedInput.type.env',
    'typedInput.type.cred': 'editor:typedInput.type.cred',
    'typedInput.type.conf-types': 'editor:typedInput.type.conf-types',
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
