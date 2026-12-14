// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let initNoDataAlert: () => void;
let updateEntities: (topic: string, data: Record<string, never>) => void;

function setupDialog(serverId: string) {
    document.body.innerHTML = `
        <div id="dialog-form">
            <input id="node-input-server" value="${serverId}" />
        </div>`;
}

function isShown() {
    const $alert = jQuery('#noDataAlert');
    return $alert.length === 1 && $alert.css('display') !== 'none';
}

function selectServer(serverId: string) {
    jQuery('#node-input-server').val(serverId).trigger('change');
}

function receiveData(serverId: string) {
    updateEntities(`homeassistant/entities/${serverId}`, {});
}

describe('no data warning', () => {
    beforeEach(async () => {
        vi.resetModules();
        Object.assign(globalThis, {
            $: jQuery,
            RED: { _: (id: string) => id, nodes: { node: () => undefined } },
        });
        ({ initNoDataAlert } = await import('../../../src/editor/noDataAlert'));
        ({ updateEntities } = await import('../../../src/editor/data'));
    });

    it('shows until the server sends its data', () => {
        setupDialog('server1');
        initNoDataAlert();
        expect(isShown()).toBe(true);

        receiveData('server1');
        expect(isShown()).toBe(false);
    });

    it('follows the server row', () => {
        receiveData('server1');
        setupDialog('server1');
        initNoDataAlert();
        expect(isShown()).toBe(false);

        selectServer('server2');
        expect(isShown()).toBe(true);
        selectServer('_ADD_');
        expect(isShown()).toBe(false);
    });

    it('is added once', () => {
        setupDialog('server1');
        initNoDataAlert();
        initNoDataAlert();
        expect(jQuery('#noDataAlert')).toHaveLength(1);
    });
});
