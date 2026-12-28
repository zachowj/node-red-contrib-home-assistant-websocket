// @vitest-environment jsdom
import type { NRCombobox } from '@ha-websocket/editor-components/components/NRCombobox/NRCombobox';
import { readFileSync } from 'fs';
import jQuery from 'jquery';
import nock from 'nock';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ConfigServerEditor from '../../../src/nodes/config-server/editor';

// jsdom can't run them, and the search is only a property that the editor sets
vi.mock(
    '@ha-websocket/editor-components/components/HaAccordion/HaAccordion',
    () => ({}),
);
vi.mock(
    '@ha-websocket/editor-components/components/NRCombobox/NRCombobox',
    () => ({}),
);
vi.mock(
    '@ha-websocket/editor-components/components/NREditableList/NREditableList',
    () => ({}),
);

// the tray's version check, which this isn't about
vi.mock('../../../src/editor/ha', () => ({
    default: { setup: vi.fn() },
    NodeCategory: {},
}));

const template = readFileSync(
    path.resolve(__dirname, '../../../src/nodes/config-server/editor.html'),
    'utf-8',
).replace(/<\/?script[^>]*>/g, '');

beforeEach(() => {
    vi.stubGlobal('$', jQuery);
    vi.stubGlobal('RED', {
        _: (id: string) => id,
        validators: { number: () => () => true },
    });
    nock.disableNetConnect();
    document.body.innerHTML = `<form id="node-config-dialog-edit-form">${template}</form>`;
});

afterEach(() => {
    jQuery.ajaxSetup({ beforeSend: undefined });
    document.body.innerHTML = '';
    nock.cleanAll();
    nock.enableNetConnect();
    vi.unstubAllGlobals();
});

describe('server config editor', () => {
    it('looks for Home Assistant with the auth token, under the admin root', async () => {
        // What Node-RED does to every jQuery request: only a relative URL gets
        // the API root URL and the token
        jQuery.ajaxSetup({
            beforeSend: (xhr, settings) => {
                if (/^(https?:|\/|\.)/.test(settings.url!)) return;
                settings.url = `admin-root/${settings.url}`;
                xhr.setRequestHeader('Authorization', 'Bearer token');
            },
        });
        nock(window.location.origin)
            .get('/admin-root/homeassistant/discover')
            .query(true)
            .matchHeader('authorization', 'Bearer token')
            .reply(200, [{ label: 'Home', value: 'http://ha.local:8123' }]);
        ConfigServerEditor.oneditprepare!.call({ ha_boolean: [] } as never);
        const host = document.getElementById(
            'node-config-input-host',
        ) as NRCombobox;

        await expect(host.search!('home')).resolves.toEqual([
            { label: 'Home', value: 'http://ha.local:8123' },
        ]);
    });

    it('says as text that the Base URL has an invalid format', () => {
        const notify = vi.fn();
        vi.stubGlobal('RED', {
            _: (id: string, args?: Record<string, string>) =>
                id.endsWith('.invalid_base_url_format')
                    ? `Ungültig: ${args?.url}`
                    : id,
            validators: { number: () => () => true },
            notify,
        });
        const host = document.getElementById(
            'node-config-input-host',
        ) as NRCombobox;
        host.value = 'ha.local/<b>x</b>';

        ConfigServerEditor.oneditsave!.call({} as never);

        const message = notify.mock.calls[0][0] as HTMLElement;
        expect(message.textContent).toBe(`Ungültig: ${host.value}`);
        expect(message.querySelector('b')).toBeNull();
    });
});
