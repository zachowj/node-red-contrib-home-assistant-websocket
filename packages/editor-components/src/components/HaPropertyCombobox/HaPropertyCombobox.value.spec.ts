// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { HaPropertyCombobox } from './HaPropertyCombobox.js';

beforeAll(() => {
    installRedTranslate();
    // jsdom has none, and the listbox watches its own size
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
});

describe('ha-ws-property-combobox value contract', () => {
    it('keeps a value set before it is defined or by the node editor', async () => {
        const el = document.createElement(
            'ha-ws-property-combobox',
        ) as HaPropertyCombobox;
        const events: Event[] = [];
        el.addEventListener('value-changed', (e) => events.push(e));
        document.body.append(el);
        jQuery(el).val('attributes.gone');
        expect(customElements.get('ha-ws-property-combobox')).toBeUndefined();

        await import('./HaPropertyCombobox.js');
        await el.updateComplete;

        expect(jQuery(el).val()).toBe('attributes.gone');
        // not among the suggestions, and kept
        el.items = ['state'];
        el.serverId = 's1';
        await el.updateComplete;
        expect(el.value).toBe('attributes.gone');
        el.value = '';
        await el.updateComplete;
        expect(el.value).toBe('');
        expect(events).toEqual([]);
    });

    it('suggests each path under each of its prefixes', async () => {
        await import('./HaPropertyCombobox.js');
        const el = document.createElement(
            'ha-ws-property-combobox',
        ) as HaPropertyCombobox;
        el.items = ['attributes.x', 'state'];
        el.prefixes = ['new_state.', 'old_state.'];
        document.body.append(el);
        await el.updateComplete;

        const combobox = el.shadowRoot!.querySelector('ha-ws-combobox')!;
        const suggested = await combobox.search!('state');

        expect(suggested.map((item) => item.value)).toEqual([
            'new_state.attributes.x',
            'new_state.state',
            'old_state.attributes.x',
            'old_state.state',
        ]);
    });
});
