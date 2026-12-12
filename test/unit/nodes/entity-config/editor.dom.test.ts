// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type EntityConfigEditorType from '../../../../src/nodes/entity-config/editor/editor';

vi.mock('../../../../src/editor/ha', () => ({
    default: { setup: vi.fn() },
    NodeCategory: { Config: 'config' },
}));

type Editor = typeof EntityConfigEditorType;
type HaConfig = { property: string; value: unknown }[];

let editor: Editor;

function setupDialog() {
    document.body.innerHTML = `
        <select id="node-config-input-entityType">
            <option value="switch">switch</option>
            <option value="sensor">sensor</option>
        </select>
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
                settings: { get: (_: string, def: unknown) => def },
            },
        });
        editor = (
            await import('../../../../src/nodes/entity-config/editor/editor')
        ).default;
    });

    it('changes the entity ID prefix when the entity type changes', () => {
        openEditor([]);
        expect(jQuery('.ha-object-id-prefix').text()).toBe('switch.');

        jQuery('#node-config-input-entityType').val('sensor').trigger('change');

        expect(jQuery('.ha-object-id-prefix').text()).toBe('sensor.');
        expect(jQuery('.ha-object-id-prefix')).toHaveLength(1);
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
});
