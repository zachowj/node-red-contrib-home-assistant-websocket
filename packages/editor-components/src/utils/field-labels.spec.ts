import { describe, expect, it } from 'vitest';

import {
    applyLabels,
    resolveActionDescription,
    resolveLabels,
} from './field-labels.js';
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
        expect(applyLabels(schema, undefined)).toEqual(schema);
    });
});

describe('descriptions', () => {
    const sec = (placeholders?: Record<string, unknown>): FieldSection[] => [
        {
            key: 'advanced',
            label: 'Advanced',
            description: 'Section {docs_url}',
            placeholders,
            fields: [
                {
                    name: 'a',
                    label: 'A',
                    description: 'Field {docs_url} {gone}',
                },
            ],
        },
    ];

    it('fills field and section descriptions from the placeholders', () => {
        const [out] = applyLabels(
            sec({ docs_url: 'https://x.test' }),
            undefined,
        );
        expect(out.description).toBe('Section https://x.test');
        expect(out.fields[0].description).toBe('Field https://x.test ');
        expect(out).not.toHaveProperty('placeholders');
    });

    it('fills a translated description and a translated section description', () => {
        const labels = resolveLabels(
            sec(),
            {
                [`${base}.sections.advanced.description`]:
                    'Abschnitt {docs_url}',
                [`${base}.fields.a.description`]: 'Feld {docs_url}',
            },
            ctx,
        );
        const [out] = applyLabels(sec({ docs_url: 'U' }), labels);
        expect(out.description).toBe('Abschnitt U');
        expect(out.fields[0].description).toBe('Feld U');
    });

    it('never shows raw braces for an unknown placeholder', () => {
        const [out] = applyLabels(sec(), undefined);
        expect(out.description).toBe('Section ');
    });
});

describe('resolveActionDescription', () => {
    const action = { domain: 'light', service: 'turn_on' };
    const key = 'component.light.services.turn_on.description';

    it('returns the translated description', () => {
        expect(resolveActionDescription({ [key]: 'Turns on' }, action)).toBe(
            'Turns on',
        );
    });

    it('fills placeholders and trims', () => {
        expect(
            resolveActionDescription({ [key]: ' See {docs_url} ' }, action, {
                docs_url: 'U',
            }),
        ).toBe('See U');
    });

    it('is undefined without translations or a description', () => {
        expect(resolveActionDescription(undefined, action)).toBeUndefined();
        expect(resolveActionDescription({}, action)).toBeUndefined();
        expect(resolveActionDescription({ [key]: '' }, action)).toBeUndefined();
    });
});
