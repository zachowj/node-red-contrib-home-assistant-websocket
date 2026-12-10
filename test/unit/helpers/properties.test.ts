import { describe, expect, it } from 'vitest';

import {
    getPropertyPaths,
    getSortedPropertyPaths,
} from '../../../src/helpers/properties';

const light = {
    entity_id: 'light.kitchen',
    state: 'on',
    attributes: {
        supported_color_modes: ['color_temp', 'hs'],
        effect_list: [{ name: 'rainbow' }],
        rgb_color: null,
        empty_list: [],
        empty_object: {},
    },
};

describe('getPropertyPaths', () => {
    it('lists arrays both by index and as a whole', () => {
        expect(getPropertyPaths(light)).toEqual(
            expect.arrayContaining([
                'attributes.supported_color_modes',
                'attributes.supported_color_modes.0',
                'attributes.supported_color_modes.1',
                'attributes.effect_list',
                'attributes.effect_list.0.name',
            ]),
        );
    });

    it('keeps leaves, nulls and empty containers but not object parents', () => {
        const paths = getPropertyPaths(light);

        expect(paths).toEqual(
            expect.arrayContaining([
                'entity_id',
                'state',
                'attributes.rgb_color',
                'attributes.empty_list',
                'attributes.empty_object',
            ]),
        );
        expect(paths).not.toContain('attributes');
        expect(paths).not.toContain('attributes.effect_list.0');
    });
});

describe('getSortedPropertyPaths', () => {
    it('merges objects without duplicates, top-level paths first', () => {
        const paths = getSortedPropertyPaths([
            light,
            {
                entity_id: 'sensor.temp',
                state: '20',
                attributes: { unit: 'C' },
            },
        ]);

        expect(new Set(paths).size).toBe(paths.length);
        expect(paths.slice(0, 2)).toEqual(['entity_id', 'state']);
        expect(paths).toContain('attributes.unit');
        expect(paths).toEqual([...paths.slice(0, 2), ...paths.slice(2).sort()]);
    });
});
