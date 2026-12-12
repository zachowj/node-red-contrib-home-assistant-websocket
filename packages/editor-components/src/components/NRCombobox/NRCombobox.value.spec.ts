// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { NRCombobox } from './NRCombobox.js';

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

describe('ha-ws-combobox value contract', () => {
    it('keeps a value set before it is defined or by the node editor', async () => {
        const el = document.createElement('ha-ws-combobox') as NRCombobox;
        const events: Event[] = [];
        el.addEventListener('value-changed', (e) => events.push(e));
        document.body.append(el);
        jQuery(el).val('early');
        expect(customElements.get('ha-ws-combobox')).toBeUndefined();

        await import('./NRCombobox.js');

        expect(jQuery(el).val()).toBe('early');
        await el.updateComplete;
        expect(el.value).toBe('early');
        el.value = '';
        await el.updateComplete;
        expect(el.value).toBe('');
        expect(events).toEqual([]);
    });
});
