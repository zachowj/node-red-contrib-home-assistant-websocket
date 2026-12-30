/* eslint-disable no-template-curly-in-string */
import { describe, expect, it } from 'vitest';

import {
    allTargetsFixed,
    expandTargets,
} from '../../../src/nodes/action/editor/expand-targets';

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

    it("puts a child device with no area in its parent's", () => {
        const withChild = {
            ...registries,
            devices: [
                ...registries.devices,
                { id: 'child', parent_device_id: 'd1', labels: [] },
            ],
            entityRegistry: [
                { entity_id: 'light.child', device_id: 'child', labels: [] },
            ],
        };
        expect(expandTargets({ area: ['kitchen'] }, withChild)).toEqual([
            'light.child',
        ]);
    });

    it("expands a device, named or labelled, to its children's entities", () => {
        const withChild = {
            ...registries,
            devices: [
                ...registries.devices,
                { id: 'child', parent_device_id: 'd2', labels: [] },
            ],
            entityRegistry: [
                { entity_id: 'light.child', device_id: 'child', labels: [] },
            ],
        };
        expect(expandTargets({ device: ['d2'] }, withChild)).toEqual([
            'light.child',
        ]);
        expect(expandTargets({ label: ['tag'] }, withChild)).toEqual([
            'light.child',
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

    it.each(['{{payload.id}}', '${LIGHT}', 'all'])(
        'leaves out %s and keeps what the real targets stand for',
        (id) => {
            expect(
                expandTargets(
                    { entity: [id, 'light.z'], area: ['kitchen', '{{area}}'] },
                    registries,
                ),
            ).toEqual(['light.z', 'light.a']);
        },
    );
});

describe('allTargetsFixed', () => {
    it.each([
        ['a template', { entity: ['{{payload.id}}'] }],
        ['an environment variable', { entity: ['${LIGHT}'] }],
        ['all', { entity: ['all'] }],
        ['a template beside a real id', { entity: ['light.a', '{{id}}'] }],
        ['a variable beside a real id', { entity: ['light.a', '${LIGHT}'] }],
        ['all beside a real id', { entity: ['light.a', 'all'] }],
        ['a dynamic device', { device: ['{{id}}'] }],
        ['a dynamic area', { area: ['${AREA}'] }],
        ['a dynamic floor', { floor: ['{{id}}'] }],
        ['a dynamic label', { label: ['{{id}}'] }],
        [
            'a dynamic area beside a real entity',
            {
                entity: ['light.a'],
                area: ['{{id}}'],
            },
        ],
    ])('is false for %s', (_name, targets) => {
        expect(allTargetsFixed(targets)).toBe(false);
    });

    it.each([
        ['real ids', { entity: ['light.a'], area: ['kitchen'] }],
        ['an area whose id is all', { area: ['all'] }],
    ])('is true for %s', (_name, targets) => {
        expect(allTargetsFixed(targets)).toBe(true);
    });
});
