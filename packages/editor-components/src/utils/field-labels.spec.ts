import { describe, expect, it } from 'vitest';

import { applyLabels, resolveLabels } from './field-labels.js';
import type { FieldSection } from './field-schema.js';

const schema: FieldSection[] = [
    {
        key: 'advanced',
        label: 'Advanced',
        fields: [
            { name: 'brightness', label: 'Brightness (name)' },
            {
                name: 'mode',
                label: 'mode',
                selector: {
                    select: { translation_key: 'modes', options: ['a', 'b'] },
                },
            },
            {
                name: 'temp',
                label: 'temp',
                selector: {
                    number: {
                        translation_key: 'temps',
                        unit_of_measurement: 'k',
                    },
                },
            },
        ],
    },
];
const ctx = { domain: 'light', service: 'turn_on' };
const base = 'component.light.services.turn_on';

describe('resolveLabels', () => {
    it('is empty with no translations', () => {
        expect(resolveLabels(schema, undefined, ctx)).toEqual({});
        expect(resolveLabels(schema, {}, ctx)).toEqual({});
    });

    it('reads field, section, option and unit translations', () => {
        const labels = resolveLabels(
            schema,
            {
                [`${base}.fields.brightness.name`]: 'Helligkeit',
                [`${base}.fields.brightness.description`]: 'Wie hell',
                [`${base}.sections.advanced.name`]: 'Erweitert',
                'component.light.selector.modes.options.a': 'Eins',
                'component.light.selector.temps.unit_of_measurement.k':
                    'Kelvin',
            },
            ctx,
        );
        expect(labels.fields?.brightness).toEqual({
            label: 'Helligkeit',
            description: 'Wie hell',
        });
        expect(labels.sections?.advanced).toBe('Erweitert');
        expect(labels.options?.mode).toEqual({ a: 'Eins' });
        expect(labels.units?.temp).toBe('Kelvin');
    });
});

describe('applyLabels', () => {
    it('keeps the get_services name and key where nothing is translated', () => {
        const out = applyLabels(schema, {
            fields: { brightness: { label: 'Helligkeit' } },
        });
        expect(out[0].label).toBe('Advanced');
        expect(out[0].fields[0].label).toBe('Helligkeit');
        expect(out[0].fields[1].label).toBe('mode');
    });

    it('labels options and units', () => {
        const out = applyLabels(schema, {
            options: { mode: { a: 'Eins' } },
            units: { temp: 'Kelvin' },
        });
        expect(out[0].fields[1].selector).toEqual({
            select: {
                translation_key: 'modes',
                options: [{ value: 'a', label: 'Eins' }, 'b'],
            },
        });
        expect(out[0].fields[2].suffix).toBe('Kelvin');
    });

    it('returns the schema as is without labels', () => {
        expect(applyLabels(schema, undefined)).toBe(schema);
    });
});
