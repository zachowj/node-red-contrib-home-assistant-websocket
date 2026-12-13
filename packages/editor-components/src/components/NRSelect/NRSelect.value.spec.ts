// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeAll, describe, expect, it } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { NRSelect } from './NRSelect.js';

beforeAll(() => installRedTranslate());

describe('ha-ws-select value contract', () => {
    it('keeps a value set before it is defined or by the node editor', async () => {
        const el = document.createElement('ha-ws-select') as NRSelect;
        const events: Event[] = [];
        el.addEventListener('value-changed', (e) => events.push(e));
        document.body.append(el);
        jQuery(el).val('early');
        expect(customElements.get('ha-ws-select')).toBeUndefined();

        await import('./NRSelect.js');

        expect(jQuery(el).val()).toBe('early');
        await el.updateComplete;
        expect(el.value).toBe('early');
        el.value = '';
        await el.updateComplete;
        expect(el.value).toBe('');
        expect(events).toEqual([]);
    });
});
