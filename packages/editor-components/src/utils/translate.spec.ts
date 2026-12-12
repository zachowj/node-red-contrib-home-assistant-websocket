import { afterEach, describe, expect, it, vi } from 'vitest';

import { mockRedTranslate } from '../test-helpers/red-i18n.js';
import { t } from './translate.js';

type Resources = Record<string, Record<string, string>>;

const NS = 'node-red-contrib-home-assistant-websocket/all';

/**
 * A stand-in for Node-RED's `RED._` (i18next `t`). Like the i18next in
 * Node-RED 3.1.1, any falsy `fallbackLng` (including `false`) is ignored, so
 * only `[]` stops the fallback to en-US. A missing key yields `defaultValue`,
 * or the bare key.
 */
function stubRed(language: string, resources: Resources) {
    const underscore = vi.fn(
        (
            id: string,
            options: {
                lng?: string;
                fallbackLng?: unknown;
                defaultValue?: string;
                [arg: string]: unknown;
            } = {},
        ) => {
            const lng = options.lng ?? language;
            const lookup = (l: string) => resources[l]?.[id];
            let text = lookup(lng);
            if (text === undefined && !options.fallbackLng) {
                text = lookup('en-US');
            }
            if (text === undefined) {
                return options.defaultValue ?? id.slice(id.indexOf(':') + 1);
            }
            return text.replace(/__(\w+)__/g, (_m, name) =>
                String(options[name]),
            );
        },
    );
    vi.stubGlobal('window', { RED: { _: underscore } });
    return underscore;
}

describe('t', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('returns the key when RED is absent', () => {
        vi.stubGlobal('window', {});
        expect(t('common.add')).toBe('common.add');
    });

    it('uses our key in the editor language first', () => {
        stubRed('de', {
            de: {
                [`${NS}:editor-components.common.add`]: 'Hinzufügen',
                'editor:editor.configAdd': 'Kern hinzufügen',
            },
            'en-US': { [`${NS}:editor-components.common.add`]: 'Add' },
        });
        expect(t('common.add')).toBe('Hinzufügen');
    });

    it('falls back to the mapped Node-RED core key in the editor language before our English', () => {
        stubRed('de', {
            de: { 'editor:editor.configAdd': 'Hinzufügen (Kern)' },
            'en-US': {
                [`${NS}:editor-components.common.add`]: 'Add',
                'editor:editor.configAdd': 'Add',
            },
        });
        expect(t('common.add')).toBe('Hinzufügen (Kern)');
    });

    it('prefers core over our English that Node-RED merged into the language', () => {
        // Node-RED fills the gaps of a locale file we ship with en-US.
        stubRed('zh-CN', {
            'zh-CN': {
                [`${NS}:editor-components.common.add`]: 'Add',
                'editor:editor.configAdd': '添加',
            },
            'en-US': {
                [`${NS}:editor-components.common.add`]: 'Add',
                'editor:editor.configAdd': 'Add',
            },
        });
        expect(t('common.add')).toBe('添加');
    });

    it('keeps our English wording in an English editor', () => {
        stubRed('en-US', {
            'en-US': {
                [`${NS}:editor-components.common.remove`]: 'Remove',
                'editor:common.label.delete': 'Delete',
            },
        });
        expect(t('common.remove')).toBe('Remove');
    });

    it('falls back to our key in en-US last', () => {
        stubRed('de', {
            de: {},
            'en-US': {
                [`${NS}:editor-components.common.add`]: 'Add',
                'editor:editor.configAdd': 'Add',
            },
        });
        expect(t('common.add')).toBe('Add');
    });

    it('does not consult core for keys without a mapping', () => {
        stubRed('de', {
            de: {},
            'en-US': { [`${NS}:editor-components.list.empty`]: 'No items' },
        });
        expect(t('list.empty')).toBe('No items');
    });

    it('returns the key when no step has a translation', () => {
        stubRed('de', { de: {}, 'en-US': {} });
        expect(t('list.empty')).toBe('list.empty');
    });

    it('interpolates args', () => {
        stubRed('en-US', {
            'en-US': { [`${NS}:editor-components.list.count`]: '__n__ items' },
        });
        expect(t('list.count', { n: 3 })).toBe('3 items');
    });

    it('resolves our en-US strings through the Storybook mock', () => {
        vi.stubGlobal('window', { RED: { _: mockRedTranslate } });
        expect(t('common.add')).toBe('Add');
        expect(t('no.such.key')).toBe('no.such.key');
    });
});
