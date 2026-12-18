import { describe, expect, it } from 'vitest';

import { expandTargets } from '../../../src/nodes/action/editor/expand-targets';

const registries: any = {
    entities: [],
    floors: [],
    labels: [],
    areas: [
        { area_id: 'kitchen', floor_id: 'ground', labels: [] },
        { area_id: 'hall', floor_id: 'upper', labels: ['tag'] },
    ],
    devices: [
        { id: 'd1', area_id: 'kitchen', labels: [] },
        { id: 'd2', area_id: undefined, labels: ['tag'] },
    ],
    entityRegistry: [
        { entity_id: 'light.a', device_id: 'd1', area_id: null, labels: [] },
        { entity_id: 'light.b', device_id: 'd1', area_id: 'hall', labels: [] },
        { entity_id: 'light.c', device_id: 'd2', area_id: null, labels: [] },
        { entity_id: 'light.d', device_id: null, area_id: null, labels: ['x'] },
    ],
};

describe('expandTargets', () => {
    it('has nothing to expand without targets', () => {
        expect(expandTargets({ entity: [], area: [] }, registries)).toBe(
            undefined,
        );
    });

    it('keeps entity ids', () => {
        expect(expandTargets({ entity: ['light.z'] }, registries)).toEqual([
            'light.z',
        ]);
    });

    it('expands a device to its entities', () => {
        expect(expandTargets({ device: ['d1'] }, registries)).toEqual([
            'light.a',
            'light.b',
        ]);
    });

    it('expands an area, with an entity own area over its device', () => {
        expect(expandTargets({ area: ['kitchen'] }, registries)).toEqual([
            'light.a',
        ]);
    });

    it('expands a floor through its areas', () => {
        expect(expandTargets({ floor: ['upper'] }, registries)).toEqual([
            'light.b',
        ]);
    });

    it('expands a label on areas, devices and entities', () => {
        expect(
            expandTargets({ label: ['tag', 'x'] }, registries)?.sort(),
        ).toEqual(['light.b', 'light.c', 'light.d']);
    });
});
