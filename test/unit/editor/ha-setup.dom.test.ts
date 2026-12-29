// @vitest-environment jsdom
import jQuery from 'jquery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let ha: typeof import('../../../src/editor/ha').default;
let haServer: typeof import('../../../src/editor/haserver');

/** A control that shows a server's data. */
class Control extends HTMLElement {
    serverId = '';
}
customElements.define('test-server-control', Control);

const controls = () =>
    [...document.querySelectorAll<Control>('test-server-control')].map(
        (control) => control.serverId,
    );

function tray(form = 'dialog-form', field = 'node-input-server') {
    document.body.innerHTML = `
        <form id="${form}">
            <div><select id="${field}">
                <option value=""></option>
                <option>one</option>
                <option>two</option>
            </select></div>
            <test-server-control></test-server-control>
            <div><test-server-control></test-server-control></div>
        </form>`;
}

function node(server: string, category = 'home_assistant') {
    return {
        server,
        type: 'api-current-state',
        _def: { category },
    } as unknown as Parameters<typeof ha.setup>[0];
}

/** As Node-RED does before `oneditprepare`. */
function fill(value: string) {
    document.querySelector<HTMLSelectElement>('select')!.value = value;
}

describe('ha.setup server wiring', () => {
    beforeEach(async () => {
        vi.resetModules();
        vi.stubGlobal('$', jQuery);
        vi.stubGlobal('RED', {
            _: (id: string) => id,
            settings: { get: (_key: string, def: unknown) => def },
            nodes: {
                node: () => undefined,
                eachConfig: (each: (n: unknown) => boolean) => {
                    each({ id: 'two', type: 'server' });
                },
                registry: { getNodeSetForType: () => undefined },
            },
        });
        ({ default: ha } = await import('../../../src/editor/ha'));
        haServer = await import('../../../src/editor/haserver');
    });

    afterEach(() => vi.unstubAllGlobals());

    it('sets the server on every control of the tray that shows its data', () => {
        tray();
        fill('one');

        ha.setup(node('one'));

        expect(controls()).toEqual(['one', 'one']);
        expect(haServer.getSelectedServerId()).toBe('one');
    });

    it('sets the server picked later', () => {
        tray();
        fill('one');
        ha.setup(node('one'));

        jQuery('#node-input-server').val('two').trigger('change');

        expect(controls()).toEqual(['two', 'two']);
    });

    it('selects the default server of a node without one', () => {
        tray();

        ha.setup(node(''));

        expect(controls()).toEqual(['two', 'two']);
    });

    it('warns below the server row until its data arrives', () => {
        tray();
        fill('one');

        ha.setup(node('one'));

        const alert = document.getElementById('noDataAlert')!;
        expect(alert.hidden).toBe(false);
        expect(alert.previousElementSibling?.querySelector('select')).not.toBe(
            null,
        );
    });

    it('shows and hides the rows with a rule', () => {
        tray();
        fill('one');
        document
            .querySelector('form')!
            .insertAdjacentHTML(
                'beforeend',
                '<div id="row" data-show-when="node-input-server=two"></div>',
            );

        ha.setup(node('one'));
        const row = document.getElementById('row')!;
        expect(row.style.display).toBe('none');

        jQuery('#node-input-server').val('two').trigger('change');
        expect(row.style.display).not.toBe('none');
    });

    // The config server's rows are its own dialog's
    it("shows and hides the rows of a config node's dialog", () => {
        tray('node-config-dialog-edit-form', 'node-config-input-server');
        document
            .querySelector('form')!
            .insertAdjacentHTML(
                'beforeend',
                '<div id="row" data-show-when="node-config-input-server"></div>',
            );

        ha.setup(node('', 'config'));

        expect(document.getElementById('row')!.style.display).toBe('none');
    });

    // The entity config's editor follows its own server row, and the tray of
    // the node below it keeps its own
    it("leaves a config node's dialog alone", () => {
        tray('node-config-dialog-edit-form', 'node-config-input-server');
        fill('one');

        ha.setup(node('one', 'config'));

        expect(controls()).toEqual(['', '']);
    });
});
