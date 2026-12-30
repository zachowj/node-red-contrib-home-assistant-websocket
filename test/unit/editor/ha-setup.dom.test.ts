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

const notify = vi.fn();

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

describe('ha.setup', () => {
    beforeEach(async () => {
        vi.resetModules();
        notify.mockClear();
        vi.stubGlobal('$', jQuery);
        // jsdom has none, and the lib's rows watch their size
        vi.stubGlobal(
            'ResizeObserver',
            class {
                observe() {}
                disconnect() {}
            },
        );
        vi.stubGlobal('RED', {
            _: (id: string) => id,
            notify,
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

    it('marks a group while none of its checkboxes is ticked', () => {
        tray();
        fill('one');
        document.querySelector('form')!.insertAdjacentHTML(
            'beforeend',
            `<div id="group" data-require-one>
                    <input type="checkbox" id="node-input-a" />
                    <input type="checkbox" id="node-input-b" />
                </div>`,
        );
        const group = document.getElementById('group')!;
        const marked = () => group.classList.contains('input-error');

        ha.setup(node('one'));
        expect(marked()).toBe(true);

        jQuery('#node-input-b').prop('checked', true).trigger('change');
        expect(marked()).toBe(false);

        jQuery('#node-input-b').prop('checked', false).trigger('change');
        expect(marked()).toBe(true);
    });

    for (const [name, form, category] of [
        ["a node's tray", 'dialog-form', 'home_assistant'],
        ["a config node's dialog", 'node-config-dialog-edit-form', 'config'],
    ]) {
        it(`shows what a component reports in ${name}`, () => {
            tray(form, 'other');
            ha.setup(node('', category));

            document.querySelector('test-server-control')!.dispatchEvent(
                new CustomEvent('ha-ws-notify', {
                    detail: { message: 'Copied', type: 'success' },
                    bubbles: true,
                    composed: true,
                }),
            );

            expect(notify).toHaveBeenCalledExactlyOnceWith('Copied', 'success');
        });
    }

    /** A tray with an output properties row. */
    function outputsTray() {
        tray();
        fill('one');
        document
            .querySelector('form')!
            .insertAdjacentHTML(
                'beforeend',
                '<ha-ws-output-properties id="node-input-outputProperties"></ha-ws-output-properties>',
            );
        return document.querySelector('ha-ws-output-properties')!;
    }

    it('binds the output properties again, with the types of the node', () => {
        const outputs = outputsTray();
        const rows = [
            {
                property: 'payload',
                propertyType: 'msg',
                value: '',
                valueType: 'entity',
            },
        ];
        // as Node-RED fills the field: jQuery turns each row into a string
        jQuery(outputs).val(rows as never);

        ha.setup({ ...node('one'), outputProperties: rows } as never, {
            outputTypes: ['entity', 'msg'],
        });

        expect(outputs.value).toBe(rows);
        const types = outputs.valueTypes.map((type) =>
            typeof type === 'string' ? type : type.value,
        );
        expect(types[0]).toBe('entity');
        expect(types).toContain('msg');
    });

    it('gives Done nothing to save for a node without output properties', () => {
        const outputs = outputsTray();

        ha.setup(node('one'));

        // jQuery's "" would be saved over the missing value
        expect(jQuery(outputs).val()).toBeNull();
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

    /** The entity config's dialog, on top of a node's tray. */
    function stackedDialog() {
        tray();
        fill('one');
        ha.setup(node('one'));
        document.body.insertAdjacentHTML(
            'beforeend',
            `<form id="node-config-dialog-edit-form">
                <select id="node-config-input-server">
                    <option selected>two</option>
                    <option>three</option>
                </select>
                <test-server-control></test-server-control>
            </form>`,
        );
        ha.setup({ ...node('two', 'config'), id: 'abc' } as never);
    }

    it("follows the server row of a config node's dialog, and not the tray's", () => {
        stackedDialog();
        expect(controls()).toEqual(['one', 'one', 'two']);

        jQuery('#node-config-input-server').val('three').trigger('change');

        expect(controls()).toEqual(['one', 'one', 'three']);
        expect(haServer.getSelectedServerId()).toBe('one');
    });

    it("finds a field of the open config dialog by its config node's id only", async () => {
        const { findConfigField } = await import('../../../src/editor/element');
        stackedDialog();

        expect(findConfigField('server', 'abc')?.value).toBe('two');
        expect(findConfigField('server', 'other')).toBeNull();
    });
});

describe('ha.setup companion integration wiring', () => {
    const configs: Record<string, unknown> = {
        entity: { server: 'two' },
        serverless: { server: '' },
    };

    beforeEach(async () => {
        vi.resetModules();
        vi.stubGlobal('$', jQuery);
        vi.stubGlobal('RED', {
            _: (id: string) => id,
            settings: { get: (_key: string, def: unknown) => def },
            nodes: {
                node: (id: string) => configs[id],
                eachConfig: () => {},
                registry: { getNodeSetForType: () => undefined },
            },
        });
        ({ default: ha } = await import('../../../src/editor/ha'));
        ({ setEntityType } = await import('../../../src/editor/entityType'));
    });

    afterEach(() => {
        setEntityType();
        vi.unstubAllGlobals();
    });

    let setEntityType: typeof import('../../../src/editor/entityType').setEntityType;

    function open(type: string, row: string) {
        document.body.innerHTML = `
            <form id="dialog-form">
                <ha-ws-integration-alert></ha-ws-integration-alert>
                <div>${row}</div>
                <a id="node-input-btn-entityConfig-add"></a>
                <a id="node-input-btn-exposeAsEntityConfig-add"></a>
                <ha-ws-expose-as></ha-ws-expose-as>
                <test-server-control></test-server-control>
            </form>`;
        ha.setup({
            server: 'one',
            type,
            _def: { category: 'home_assistant' },
        } as unknown as Parameters<typeof ha.setup>[0]);
    }

    const serverRow =
        '<select id="node-input-server"><option selected>one</option></select>';
    const entityConfigRow = (id: string) =>
        `<select id="node-input-entityConfig">
            <option value="${id}" selected></option>
            <option value="entity"></option>
            <option value="_ADD_"></option>
        </select>`;
    const alert = () => document.querySelector('ha-ws-integration-alert')!;
    const exposeAs = () => document.querySelector('ha-ws-expose-as')!;

    it('tells the alert what the node needs', () => {
        open('ha-webhook', serverRow);

        expect(alert().minVersion).toBe('5.1.0');
        expect(alert().serverId).toBe('one');
        expect(alert().entityConfigSelected).toBeUndefined();
        expect(exposeAs().requiresIntegration).toBe(false);
    });

    it('requires the integration to expose a node that works without it', () => {
        open('ha-tag', serverRow);

        expect(alert().minVersion).toBeUndefined();
        expect(exposeAs().requiresIntegration).toBe(true);
        expect(exposeAs().serverId).toBe('one');
    });

    it("follows an entity node's entity config to its server", () => {
        open('ha-button', entityConfigRow(''));
        expect(alert().entityConfigSelected).toBe(false);
        expect(controls()).toEqual(['']);

        jQuery('#node-input-entityConfig').val('entity').trigger('change');
        expect(alert().entityConfigSelected).toBe(true);
        expect(alert().serverId).toBe('two');
        expect(controls()).toEqual(['two']);

        jQuery('#node-input-entityConfig').val('_ADD_').trigger('change');
        expect(alert().entityConfigSelected).toBe(false);
        expect(alert().serverId).toBe('');
    });

    it('takes an entity config without a server as selected', () => {
        open('ha-button', entityConfigRow('serverless'));

        expect(alert().entityConfigSelected).toBe(true);
        expect(alert().serverId).toBe('');
    });

    it("warns below an entity node's entity config row until data arrives", () => {
        open('ha-button', entityConfigRow('entity'));

        const warning = document.getElementById('noDataAlert')!;
        expect(warning.hidden).toBe(false);
        expect(
            warning.previousElementSibling?.querySelector('select')?.id,
        ).toBe('node-input-entityConfig');
    });

    it.each([
        ['ha-button', 'entityConfig', 'button'],
        ['ha-time-entity', 'entityConfig', 'time'],
        ['ha-binary-sensor', 'entityConfig', 'binary_sensor'],
        ['ha-switch', 'entityConfig', 'switch'],
        ['ha-button', 'exposeAsEntityConfig', 'switch'],
        ['ha-tag', 'exposeAsEntityConfig', 'switch'],
    ])('%s: a config added from %s is a %s', (type, field, entityType) => {
        open(type, entityConfigRow(''));

        document.getElementById(`node-input-btn-${field}-add`)!.click();

        document.body.insertAdjacentHTML(
            'beforeend',
            '<input id="node-config-input-entityType" />',
        );
        expect(setEntityType()).toBe(true);
        expect(
            document.querySelector<HTMLInputElement>(
                '#node-config-input-entityType',
            )!.value,
        ).toBe(entityType);
    });
});
