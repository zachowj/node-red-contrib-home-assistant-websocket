// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let initNoDataAlert: (options?: { lock: boolean }) => void;
let updateEntities: (topic: string, data: Record<string, never>) => void;

function setupDialog(serverId: string) {
    document.body.innerHTML = `
        <div id="dialog-form">
            <input id="node-input-name" />
            <input id="node-input-server" value="${serverId}" />
            <input id="node-input-queue" />
        </div>`;
}

function isShown() {
    const alert = document.getElementById('noDataAlert');
    return !!alert && !alert.hidden;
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

    it("leaves an earlier dialog's warning alone", () => {
        setupDialog('server1');
        initNoDataAlert();
        const earlier = document.getElementById('noDataAlert')!;

        setupDialog('server2');
        initNoDataAlert();
        receiveData('server1');

        expect(earlier.hidden).toBe(false);
        expect(isShown()).toBe(true);
    });

    it('sits directly below the server row', () => {
        setupDialog('server1');
        initNoDataAlert();
        expect(
            document.getElementById('node-input-server')!.nextElementSibling
                ?.id,
        ).toBe('noDataAlert');
    });

    it('locks the rows below itself when asked to', () => {
        setupDialog('server1');
        initNoDataAlert({ lock: true });
        const inert = (id: string) =>
            document.getElementById(id)!.hasAttribute('inert');

        expect(inert('noDataAlert')).toBe(false);
        expect(inert('node-input-queue')).toBe(true);
        expect(document.getElementById('noDataAlert')!.textContent).toMatch(
            /home-assistant\.ui\.no_data_locked$/,
        );

        receiveData('server1');
        expect(inert('node-input-queue')).toBe(false);
    });

    it('leaves the rows alone otherwise', () => {
        setupDialog('server1');
        initNoDataAlert();

        expect(
            document.getElementById('node-input-queue')!.hasAttribute('inert'),
        ).toBe(false);
        expect(document.getElementById('noDataAlert')!.textContent).toMatch(
            /home-assistant\.ui\.no_data$/,
        );
    });

    it('is added once', () => {
        setupDialog('server1');
        initNoDataAlert();
        initNoDataAlert();
        expect(jQuery('#noDataAlert')).toHaveLength(1);
    });
});
