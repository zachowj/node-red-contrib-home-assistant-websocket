// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EntityType } from '../../../../src/const';
import type * as ExposeNode from '../../../../src/editor/exposenode';
import type EntityConfigEditorType from '../../../../src/nodes/entity-config/editor/editor';

vi.mock('../../../../src/editor/ha', () => ({
    default: { setup: vi.fn() },
    NodeCategory: { Config: 'config' },
}));

type Editor = typeof EntityConfigEditorType;
type HaConfig = { property: string; value: any }[];
type Form = HTMLElementTagNameMap['ha-ws-entity-config-form'];

let editor: Editor;
let exposeNode: typeof ExposeNode;

function setupDialog() {
    document.body.innerHTML = `
        <div id="entity-type-row">
            <select id="node-config-input-entityType">
                <option value="switch">switch</option>
                <option value="sensor">sensor</option>
                <option value="select">select</option>
            </select>
        </div>
        <select id="node-config-input-server"><option value="server1"></option></select>
        <select id="node-config-input-deviceConfig"><option value="x"></option></select>
        <ha-ws-entity-config-form id="ha-entity-config-form"></ha-ws-entity-config-form>
        <div id="node-config-input-resend"></div>`;
}

const form = () => document.querySelector<Form>('ha-ws-entity-config-form')!;

/** Waits for the form and its rows to render. */
async function settle(el: Element = form()) {
    await (el as Form).updateComplete;
    for (const child of el.shadowRoot?.querySelectorAll('*') ?? []) {
        if ('updateComplete' in child) await settle(child);
    }
}

const row = (id: string) =>
    form().shadowRoot!.querySelector<HTMLElement>(`[data-field="${id}"]`)!;

const textField = (id: string) =>
    row(id).querySelector('ha-ws-text-field')!.shadowRoot!;

const input = (id: string) => textField(id).querySelector('input')!;

async function type(id: string, value: string) {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
}

/** As the select announces a choice, or Node-RED the value it has. */
async function announceType() {
    jQuery('#node-config-input-entityType').trigger('change');
    await settle();
}

async function selectType(entityType: string) {
    jQuery('#node-config-input-entityType').val(entityType);
    await announceType();
}

async function openEditor(haConfig: HaConfig, entityType = 'switch') {
    const node = { id: 'abc123', deviceConfig: 'x', haConfig } as any;
    jQuery('#node-config-input-entityType').val(entityType);
    editor.oneditprepare!.call(node);
    // as Node-RED does after `oneditprepare`
    await announceType();
    return node;
}

function save(node: { haConfig: HaConfig }) {
    editor.oneditsave!.call(node as any);
    return node.haConfig;
}

const prefix = () =>
    textField('object_id').querySelector('.prefix')?.textContent?.trim();

const adminGet = vi.fn();

/** `haConfig.validate`, as Node-RED calls it: on the node. */
const validate = (
    haConfig: HaConfig,
    node: { id?: string; entityType?: string } = {},
) =>
    (
        editor.defaults.haConfig.validate as (
            this: unknown,
            v: unknown,
        ) => boolean
    ).call({ id: 'abc123', entityType: 'switch', ...node }, haConfig);

vi.mock('../../../../src/editor/node-red/requests', () => ({
    adminGet: (path: string) => adminGet(path),
}));

describe('entity config editor', () => {
    beforeEach(async () => {
        vi.resetModules();
        adminGet.mockReset();
        setupDialog();
        Object.assign(globalThis, {
            $: jQuery,
            RED: {
                _: (id: string) => id,
                nodes: { node: vi.fn(() => null) },
                settings: { get: (_: string, def: unknown) => def },
            },
        });
        editor = (
            await import('../../../../src/nodes/entity-config/editor/editor')
        ).default;
        exposeNode = await import('../../../../src/editor/exposenode');
    });

    it('changes the entity ID prefix when the entity type changes', async () => {
        await openEditor([]);
        expect(prefix()).toBe('switch.');

        await selectType('sensor');

        expect(prefix()).toBe('sensor.');
    });

    it('drops unsaved values when the entity type changes, not when it is announced again', async () => {
        const node = await openEditor([{ property: 'name', value: 'Lamp' }]);
        await type('name', 'Typed');

        await selectType('switch');
        expect(save(node)).toContainEqual({
            property: 'name',
            value: 'Typed',
        });

        await selectType('sensor');
        expect(input('name').value).toBe('Lamp');
        expect(save(node)).toContainEqual({ property: 'name', value: 'Lamp' });
    });

    it('shows the resend row for a sensor only', async () => {
        const resend = () =>
            document.getElementById('node-config-input-resend')!;
        await openEditor([]);
        expect(resend().style.display).toBe('none');

        await selectType('sensor');

        expect(resend().style.display).toBe('');
    });

    it('shows the entity ID help and takes its placeholder from the typed name', async () => {
        await openEditor([{ property: 'name', value: 'Kitchen' }]);
        expect(textField('object_id').textContent).toContain(
            'ha-entity-config.data.label.object_id_help',
        );

        await type('name', 'Caf\u00e9  Lamp #2');

        expect(input('object_id').placeholder).toBe('cafe_lamp_2');
    });

    it('passes each select its translated labels', async () => {
        await openEditor([], 'sensor');

        const field = form().options.find((f) => f.id === 'state_class')!;

        expect(field.optionLabels?.total).toMatch(
            /ha-entity-config\.data\.label\.state_class_options\.total$/,
        );
    });

    describe('a select without options', () => {
        const isValid = (
            options: string[],
            node: { id?: string; entityType: string },
        ) => validate([{ property: 'options', value: options }], node);

        it('is invalid while its tray is open, by the type picked there', async () => {
            await openEditor([], 'select');

            // a new config's saved type lags behind the tray's
            expect(isValid([], { entityType: 'switch' })).toBe(false);
            expect(isValid(['a'], { entityType: 'switch' })).toBe(true);
        });

        it('is invalid with the tray closed, by the saved type', () => {
            document.body.innerHTML = '';

            expect(isValid([], { entityType: 'select' })).toBe(false);
            expect(isValid(['a'], { entityType: 'select' })).toBe(true);
            expect(isValid([], { entityType: 'switch' })).toBe(true);
        });

        it.each([
            ['select', 'switch', true],
            ['switch', 'select', false],
        ])(
            "ignores another config's open %s tray for a saved %s",
            async (trayType, entityType, valid) => {
                await openEditor([], trayType);

                expect(isValid([], { id: 'other', entityType })).toBe(valid);
            },
        );
    });

    const isTypeShown = () =>
        jQuery('#entity-type-row').css('display') !== 'none';

    it('shows the type for a new config when no node set it', async () => {
        await openEditor([]);

        expect(isTypeShown()).toBe(true);
    });

    it('hides the type set by the node a new config is added from', async () => {
        const { saveEntityType } =
            await import('../../../../src/nodes/entity-config/editor/helpers');
        const addButton = document.createElement('a');
        addButton.id = 'node-input-btn-entityConfig-add';
        document.body.append(addButton);
        saveEntityType(EntityType.Sensor);
        addButton.click();

        await openEditor([]);

        expect(isTypeShown()).toBe(false);
        expect(jQuery('#node-config-input-entityType').val()).toBe('sensor');
    });

    it('hides the type of an existing config', async () => {
        vi.mocked(RED.nodes.node).mockReturnValue({ id: 'abc123' } as any);
        adminGet.mockReturnValue(new Promise(() => {}));

        await openEditor([], 'sensor');

        expect(isTypeShown()).toBe(false);
        expect(jQuery('#node-config-input-entityType').val()).toBe('sensor');
        expect(prefix()).toBe('sensor.');
    });

    it('saves a config without an entity ID with an empty one', async () => {
        const node = await openEditor([{ property: 'name', value: 'Lamp' }]);

        const saved = save(node);

        expect(saved).toContainEqual({ property: 'name', value: 'Lamp' });
        expect(saved).toContainEqual({ property: 'object_id', value: '' });
    });

    it('saves the entity ID that was entered', async () => {
        const node = await openEditor([
            { property: 'object_id', value: 'lamp' },
        ]);
        await type('object_id', 'kitchen_lamp');

        expect(save(node)).toContainEqual({
            property: 'object_id',
            value: 'kitchen_lamp',
        });
    });

    it.each([
        ['Foo Bar', false],
        ['foo-bar', false],
        ['foo_bar', true],
        ['', true],
    ])('validates the saved entity ID "%s"', (value, valid) => {
        expect(validate([{ property: 'object_id', value }])).toBe(valid);
    });

    describe('label', () => {
        const label = (node: Record<string, unknown>) =>
            (editor.label as (this: unknown) => string).call({
                id: 'abc123',
                entityType: 'switch',
                haConfig: [],
                ...node,
            });

        it('uses the node name when it is set', () => {
            expect(
                label({
                    name: 'My config',
                    haConfig: [{ property: 'name', value: 'Lamp' }],
                }),
            ).toBe('My config');
        });

        it('falls back to the friendly name when the node name is blank', () => {
            expect(
                label({
                    name: '',
                    haConfig: [{ property: 'name', value: 'Lamp' }],
                }),
            ).toBe('Lamp');
        });

        it('falls back to the entity type and id without a friendly name', () => {
            expect(
                label({
                    name: '',
                    haConfig: [{ property: 'name', value: '' }],
                }),
            ).toBe('switch abc123');
            expect(label({ haConfig: undefined })).toBe('switch abc123');
        });
    });

    describe('companion version hint', () => {
        function setCompanionVersion(version: string) {
            exposeNode.updateIntegration('homeassistant/integration/server1', {
                version,
            });
        }

        const hint = () => row('object_id').querySelector('ha-ws-alert');

        async function isHintShown() {
            await settle();
            return hint() !== null;
        }

        it('shows a hint when an entity ID is set and the companion is too old', async () => {
            setCompanionVersion('5.1.0');

            await openEditor([{ property: 'object_id', value: 'lamp' }]);

            expect(await isHintShown()).toBe(true);
        });

        it('hides the hint when the entity ID is blank', async () => {
            setCompanionVersion('5.1.0');

            await openEditor([]);

            expect(await isHintShown()).toBe(false);
        });

        it.each(['5.2.0', '5.10.0', '6.0.0'])(
            'hides the hint when the companion is %s',
            async (version) => {
                setCompanionVersion(version);

                await openEditor([{ property: 'object_id', value: 'lamp' }]);

                expect(await isHintShown()).toBe(false);
            },
        );

        it('hides the hint when the companion version is unknown', async () => {
            await openEditor([{ property: 'object_id', value: 'lamp' }]);

            expect(await isHintShown()).toBe(false);
        });

        it('hides the hint when the companion is not loaded', async () => {
            setCompanionVersion('0.0.0');

            await openEditor([{ property: 'object_id', value: 'lamp' }]);

            expect(await isHintShown()).toBe(false);
        });

        it('treats a whitespace-only entity ID as entered, like validation does', async () => {
            setCompanionVersion('5.1.0');
            await openEditor([]);

            await type('object_id', '  ');

            expect(input('object_id').getAttribute('aria-invalid')).toBe(
                'true',
            );
            expect(await isHintShown()).toBe(true);
        });

        it('follows the entity ID as it is typed', async () => {
            setCompanionVersion('5.1.0');
            await openEditor([]);

            await type('object_id', 'lamp');
            expect(await isHintShown()).toBe(true);

            await type('object_id', '');
            expect(await isHintShown()).toBe(false);
        });

        it('rechecks when another server is selected', async () => {
            setCompanionVersion('5.1.0');
            exposeNode.updateIntegration('homeassistant/integration/server2', {
                version: '5.2.0',
            });
            jQuery('#node-config-input-server').append(
                '<option value="server2"></option>',
            );
            await openEditor([{ property: 'object_id', value: 'lamp' }]);

            jQuery('#node-config-input-server')
                .val('server2')
                .trigger('change');

            expect(await isHintShown()).toBe(false);
        });

        it('shows the hint when the companion version arrives after the dialog opens', async () => {
            await openEditor([{ property: 'object_id', value: 'lamp' }]);
            expect(await isHintShown()).toBe(false);

            setCompanionVersion('5.1.0');

            expect(await isHintShown()).toBe(true);
        });

        it('ignores a companion version from another server', async () => {
            await openEditor([{ property: 'object_id', value: 'lamp' }]);

            exposeNode.updateIntegration('homeassistant/integration/server2', {
                version: '5.1.0',
            });

            expect(await isHintShown()).toBe(false);
        });

        it('keeps one hint after the entity type changes', async () => {
            setCompanionVersion('5.1.0');
            await openEditor([{ property: 'object_id', value: 'lamp' }]);

            await selectType('sensor');

            expect(
                row('object_id').querySelectorAll('ha-ws-alert'),
            ).toHaveLength(1);
        });

        it('says which version is needed and links to the releases', async () => {
            setCompanionVersion('5.1.0');
            await openEditor([{ property: 'object_id', value: 'lamp' }]);
            await settle();

            expect(hint()!.textContent).toContain('object_id_companion_alert');
            expect(hint()!.querySelector('a')!.getAttribute('href')).toBe(
                'https://github.com/zachowj/hass-node-red/releases',
            );
        });

        it('does not block saving', async () => {
            setCompanionVersion('5.1.0');
            const node = await openEditor([
                { property: 'object_id', value: 'lamp' },
            ]);
            expect(validate([{ property: 'object_id', value: 'lamp' }])).toBe(
                true,
            );
            expect(save(node)).toContainEqual({
                property: 'object_id',
                value: 'lamp',
            });
        });
    });

    describe('values changed at runtime', () => {
        let respond: (config: unknown) => void;

        const shownValue = (id: string) =>
            row(id)
                .parentElement!.querySelector('.runtime')
                ?.textContent?.trim();

        const shownValues = () =>
            form().shadowRoot!.querySelectorAll('.runtime');

        beforeEach(() => {
            adminGet.mockImplementation(
                () => new Promise((resolve) => (respond = resolve)),
            );
            vi.mocked(RED.nodes.node).mockReturnValue({ id: 'abc123' } as any);
        });

        async function answer(config: unknown) {
            respond(config);
            await new Promise((resolve) => setTimeout(resolve));
            await settle();
        }

        it('asks for the values of the config being edited', async () => {
            const node = { id: 'abc123', deviceConfig: 'x', haConfig: [] };

            editor.oneditprepare!.call(node as any);

            expect(adminGet).toHaveBeenCalledExactlyOnceWith(
                'homeassistant/runtimeConfig/abc123',
            );
        });

        it('shows the current value only under a changed field', async () => {
            await openEditor([
                { property: 'name', value: 'Lamp' },
                { property: 'icon', value: 'mdi:sun' },
            ]);
            await answer({ name: 'Lamp', icon: 'mdi:moon' });

            expect(shownValue('icon')).toContain('mdi:moon');
            expect(shownValues()).toHaveLength(1);
        });

        it('shows the values again after the type changes', async () => {
            await openEditor([]);
            await answer({ name: '<b>New</b>' });
            await selectType('sensor');

            expect(shownValue('name')).toContain('<b>New</b>');
            expect(shownValues()).toHaveLength(1);
        });

        it('keeps the editor value when saving', async () => {
            const node = await openEditor([
                { property: 'icon', value: 'mdi:sun' },
            ]);
            await answer({ icon: 'mdi:moon' });

            expect(save(node)).toContainEqual({
                property: 'icon',
                value: 'mdi:sun',
            });
        });

        it('does not ask for a config that is not in the flow yet', async () => {
            vi.mocked(RED.nodes.node).mockReturnValue(null as any);

            await openEditor([]);

            expect(adminGet).not.toHaveBeenCalled();
        });
    });
});
