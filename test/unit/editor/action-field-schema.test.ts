import { describe, expect, it } from 'vitest';

import { buildFieldSchema } from '../../../src/nodes/action/editor/field-schema';

describe('buildFieldSchema', () => {
    it('humanises a key Home Assistant sends no name for', () => {
        const [section] = buildFieldSchema({
            fields: { entity_id: { selector: { entity: {} } } },
        })!;
        expect(section.fields[0].label).toBe('Entity ID');
    });

    it('has no schema for an unknown action or one without fields', () => {
        expect(buildFieldSchema(undefined)).toBeUndefined();
        expect(buildFieldSchema({ fields: {} })).toBeUndefined();
    });

    it('uses the key when Home Assistant sends no name', () => {
        const schema = buildFieldSchema({
            fields: { brightness: { selector: { number: {} } } },
        });
        expect(schema).toEqual([
            {
                label: '',
                fields: [
                    {
                        name: 'brightness',
                        label: 'Brightness',
                        selector: { number: {} },
                    },
                ],
            },
        ]);
    });

    it('keeps required, default, description and a given name', () => {
        const [section] = buildFieldSchema({
            fields: {
                effect: {
                    name: 'Effect',
                    description: 'Light effect',
                    required: true,
                    default: 'none',
                    selector: { text: null },
                },
            },
        })!;
        expect(section.fields[0]).toEqual({
            name: 'effect',
            label: 'Effect',
            description: 'Light effect',
            required: true,
            default: 'none',
            selector: { text: null },
        });
    });

    it('groups plain fields and gives each section its own group', () => {
        const schema = buildFieldSchema({
            fields: {
                a: { selector: { boolean: {} } },
                advanced_fields: {
                    collapsed: true,
                    fields: { b: { selector: { number: {} } } },
                },
                c: {},
            },
        })!;
        expect(
            schema.map((s) => [s.label, s.collapsed, s.fields.length]),
        ).toEqual([
            ['', undefined, 1],
            ['advanced_fields', true, 1],
            ['', undefined, 1],
        ]);
    });

    it('leaves a field with no selector without one', () => {
        const [section] = buildFieldSchema({
            fields: { x: { selector: null } },
        })!;
        expect(section.fields[0]).not.toHaveProperty('selector');
    });
});

describe('buildFieldSchema filter', () => {
    it('passes a field filter on', () => {
        const [section] = buildFieldSchema({
            fields: {
                flash: {
                    selector: { text: null },
                    filter: { supported_features: [8] },
                },
            },
        })!;
        expect(section.fields[0].filter).toEqual({ supported_features: [8] });
    });
});

describe('buildFieldSchema descriptions', () => {
    it('keeps a section description and the placeholders of the action', () => {
        const [section] = buildFieldSchema({
            description_placeholders: { docs_url: 'https://x.test' },
            fields: {
                adv: {
                    name: 'Advanced',
                    description: 'See {docs_url}',
                    fields: { a: { selector: { text: {} } } },
                },
            },
        })!;
        expect(section.description).toBe('See {docs_url}');
        expect(section.placeholders).toEqual({ docs_url: 'https://x.test' });
    });
});
