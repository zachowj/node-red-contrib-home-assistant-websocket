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
type HaConfig = { property: string; value: unknown }[];

let editor: Editor;
let exposeNode: typeof ExposeNode;

function setupDialog() {
    document.body.innerHTML = `
        <div id="entity-type-row">
            <select id="node-config-input-entityType">
                <option value="switch">switch</option>
                <option value="sensor">sensor</option>
            </select>
        </div>
        <select id="node-config-input-server"><option value="server1"></option></select>
        <select id="node-config-input-deviceConfig"><option value="x"></option></select>
        <div id="ha-config-rows"></div>`;
}

function openEditor(haConfig: HaConfig, entityType = 'switch') {
    const node = { deviceConfig: 'x', haConfig } as any;
    jQuery('#node-config-input-entityType').val(entityType);
    editor.oneditprepare!.call(node);
    jQuery('#node-config-input-entityType').trigger('change');
    return node;
}

function save(node: { haConfig: HaConfig }) {
    editor.oneditsave!.call(node as any);
    return node.haConfig;
}

describe('entity config editor', () => {
    beforeEach(async () => {
        vi.resetModules();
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

    it('changes the entity ID prefix when the entity type changes', () => {
        openEditor([]);
        expect(jQuery('.ha-object-id-prefix').text()).toBe('switch.');

        jQuery('#node-config-input-entityType').val('sensor').trigger('change');

        expect(jQuery('.ha-object-id-prefix').text()).toBe('sensor.');
        expect(jQuery('.ha-object-id-prefix')).toHaveLength(1);
    });

    const isTypeShown = () =>
        jQuery('#entity-type-row').css('display') !== 'none';

    it('shows the type for a new config when no node set it', () => {
        openEditor([]);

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

        openEditor([]);

        expect(isTypeShown()).toBe(false);
        expect(jQuery('#node-config-input-entityType').val()).toBe('sensor');
    });

    it('hides the type of an existing config', () => {
        vi.mocked(RED.nodes.node).mockReturnValue({ id: 'abc123' } as any);
        vi.spyOn(jQuery, 'getJSON').mockReturnValue({ done: vi.fn() } as any);

        openEditor([], 'sensor');

        expect(isTypeShown()).toBe(false);
        expect(jQuery('#node-config-input-entityType').val()).toBe('sensor');
        expect(jQuery('.ha-object-id-prefix').text()).toBe('sensor.');
    });

    it('saves a config without an entity ID with an empty one', () => {
        const node = openEditor([{ property: 'name', value: 'Lamp' }]);

        const saved = save(node);

        expect(saved).toContainEqual({ property: 'name', value: 'Lamp' });
        expect(saved).toContainEqual({ property: 'object_id', value: '' });
    });

    it('saves the entity ID that was entered', () => {
        const node = openEditor([{ property: 'object_id', value: 'lamp' }]);
        jQuery('#ha-config-object_id').val('kitchen_lamp');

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
        const validate = editor.defaults.haConfig.validate as (
            v: unknown,
        ) => boolean;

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

        function isHintShown() {
            const $hint = jQuery('#objectIdCompanionAlert');
            return $hint.length === 1 && $hint.css('display') !== 'none';
        }

        it('shows a hint when an entity ID is set and the companion is too old', () => {
            setCompanionVersion('5.1.0');

            openEditor([{ property: 'object_id', value: 'lamp' }]);

            expect(isHintShown()).toBe(true);
        });

        it('hides the hint when the entity ID is blank', () => {
            setCompanionVersion('5.1.0');

            openEditor([]);

            expect(isHintShown()).toBe(false);
        });

        it.each(['5.2.0', '5.10.0', '6.0.0'])(
            'hides the hint when the companion is %s',
            (version) => {
                setCompanionVersion(version);

                openEditor([{ property: 'object_id', value: 'lamp' }]);

                expect(isHintShown()).toBe(false);
            },
        );

        it('hides the hint when the companion version is unknown', () => {
            openEditor([{ property: 'object_id', value: 'lamp' }]);

            expect(isHintShown()).toBe(false);
        });

        it('hides the hint when the companion is not loaded', () => {
            setCompanionVersion('0.0.0');

            openEditor([{ property: 'object_id', value: 'lamp' }]);

            expect(isHintShown()).toBe(false);
        });

        it('treats a whitespace-only entity ID as entered, like validation does', () => {
            setCompanionVersion('5.1.0');
            openEditor([]);

            jQuery('#ha-config-object_id').val('  ').trigger('input');

            expect(jQuery('#ha-config-object_id').hasClass('input-error')).toBe(
                true,
            );
            expect(isHintShown()).toBe(true);
        });

        it('follows the entity ID as it is typed', () => {
            setCompanionVersion('5.1.0');
            openEditor([]);

            jQuery('#ha-config-object_id').val('lamp').trigger('input');
            expect(isHintShown()).toBe(true);

            jQuery('#ha-config-object_id').val('').trigger('input');
            expect(isHintShown()).toBe(false);
        });

        it('rechecks when another server is selected', () => {
            setCompanionVersion('5.1.0');
            exposeNode.updateIntegration('homeassistant/integration/server2', {
                version: '5.2.0',
            });
            jQuery('#node-config-input-server').append(
                '<option value="server2"></option>',
            );
            openEditor([{ property: 'object_id', value: 'lamp' }]);

            jQuery('#node-config-input-server')
                .val('server2')
                .trigger('change');

            expect(isHintShown()).toBe(false);
        });

        it('shows the hint when the companion version arrives after the dialog opens', () => {
            openEditor([{ property: 'object_id', value: 'lamp' }]);
            expect(isHintShown()).toBe(false);

            setCompanionVersion('5.1.0');

            expect(isHintShown()).toBe(true);
        });

        it('ignores a companion version from another server', () => {
            openEditor([{ property: 'object_id', value: 'lamp' }]);

            exposeNode.updateIntegration('homeassistant/integration/server2', {
                version: '5.1.0',
            });

            expect(isHintShown()).toBe(false);
        });

        it('keeps one hint after the entity type changes', () => {
            setCompanionVersion('5.1.0');
            openEditor([{ property: 'object_id', value: 'lamp' }]);

            jQuery('#node-config-input-entityType')
                .val('sensor')
                .trigger('change');

            expect(jQuery('#objectIdCompanionAlert')).toHaveLength(1);
            expect(isHintShown()).toBe(true);
        });

        it('does not block saving', () => {
            setCompanionVersion('5.1.0');
            const node = openEditor([{ property: 'object_id', value: 'lamp' }]);
            const validate = editor.defaults.haConfig.validate as (
                v: unknown,
            ) => boolean;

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
        const getJSON = vi.fn(() => ({
            done: (callback: typeof respond) => {
                respond = callback;
            },
        }));

        const shownValue = (property: string) =>
            jQuery(
                `.ha-config-row[data-property="${property}"] .ha-config-runtime-value`,
            ).text();

        beforeEach(() => {
            getJSON.mockClear();
            vi.spyOn(jQuery, 'getJSON').mockImplementation(getJSON as any);
            vi.mocked(RED.nodes.node).mockReturnValue({ id: 'abc123' } as any);
        });

        it('shows the current value only under a changed field', () => {
            openEditor([
                { property: 'name', value: 'Lamp' },
                { property: 'icon', value: 'mdi:sun' },
            ]);
            respond({ name: 'Lamp', icon: 'mdi:moon' });

            expect(shownValue('icon')).toContain('mdi:moon');
            expect(jQuery('.ha-config-runtime-value')).toHaveLength(1);
        });

        it('shows the values again when the rows are rebuilt', () => {
            openEditor([]);
            respond({ name: '<b>New</b>' });
            jQuery('#node-config-input-entityType').trigger('change');

            expect(shownValue('name')).toContain('<b>New</b>');
            expect(jQuery('.ha-config-runtime-value')).toHaveLength(1);
        });

        it('keeps the editor value when saving', () => {
            const node = openEditor([{ property: 'icon', value: 'mdi:sun' }]);
            respond({ icon: 'mdi:moon' });

            expect(save(node)).toContainEqual({
                property: 'icon',
                value: 'mdi:sun',
            });
        });

        it('does not ask for a config that is not in the flow yet', () => {
            vi.mocked(RED.nodes.node).mockReturnValue(null as any);

            openEditor([]);

            expect(getJSON).not.toHaveBeenCalled();
        });
    });
});
