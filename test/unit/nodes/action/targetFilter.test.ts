/* eslint-disable camelcase -- Home Assistant's wire format */
import { describe, expect, it } from 'vitest';

import {
    allowedTargetIds,
    type TargetRegistries,
} from '../../../../src/nodes/action/editor/target-filter';

const entity = (entity_id: string, attributes: object = {}) => ({
    entity_id,
    state: 'on',
    attributes,
});

const registries = {
    entities: [
        entity('light.desk', { supported_features: 0b1010 }),
        entity('sensor.temperature', { device_class: 'temperature' }),
        entity('light.unregistered', { supported_features: 0b0001 }),
    ],
    entityRegistry: [
        {
            entity_id: 'light.desk',
            device_id: 'lamp',
            labels: ['own'],
            platform: 'hue',
        },
        {
            entity_id: 'sensor.temperature',
            area_id: 'hall',
            labels: [],
            platform: 'mqtt',
        },
    ],
    devices: [
        { id: 'lamp', area_id: 'office', labels: ['device'] },
        { id: 'other', labels: [] },
    ],
    areas: [
        { area_id: 'office', floor_id: 'upstairs', labels: ['area'] },
        { area_id: 'hall', floor_id: null, labels: [] },
    ],
    floors: [{ floor_id: 'upstairs' }, { floor_id: 'cellar' }],
    labels: [
        { label_id: 'own' },
        { label_id: 'device' },
        { label_id: 'area' },
        { label_id: 'unused' },
    ],
} as unknown as TargetRegistries;

const entities = (...args: Parameters<typeof allowedTargetIds>) =>
    allowedTargetIds(...args)?.entity;

describe('allowedTargetIds', () => {
    it('restricts nothing for an action without filters', () => {
        expect(allowedTargetIds([], registries)).toBeUndefined();
    });

    it('offers what the matching entities belong to', () => {
        expect(allowedTargetIds([{ integration: 'hue' }], registries)).toEqual({
            entity: ['light.desk'],
            device: ['lamp'],
            area: ['office'],
            floor: ['upstairs'],
            label: ['own', 'device', 'area'],
        });
    });

    it('offers what matches any of the filters, once', () => {
        expect(
            entities(
                [{ domain: ['light'] }, { integration: 'hue' }],
                registries,
            ),
        ).toEqual(['light.desk', 'light.unregistered']);
    });

    it("offers the parent's area for a child device with none", () => {
        const child = {
            ...registries,
            devices: [
                { id: 'strip', area_id: 'office', labels: [] },
                { id: 'out', parent_device_id: 'strip', labels: [] },
            ],
            entityRegistry: [
                { entity_id: 'light.out', device_id: 'out', labels: [] },
            ],
            entities: [entity('light.out')],
        };
        expect(
            allowedTargetIds([{ domain: ['light'] }], child as never)?.area,
        ).toEqual(['office']);
    });

    it("offers the parent device when a child's entity matches", () => {
        const child = {
            ...registries,
            devices: [
                { id: 'strip', area_id: 'hall', labels: ['device'] },
                {
                    id: 'out',
                    parent_device_id: 'strip',
                    area_id: 'office',
                    labels: [],
                },
            ],
            entityRegistry: [
                { entity_id: 'light.out', device_id: 'out', labels: [] },
            ],
            entities: [entity('light.out')],
        };
        expect(
            allowedTargetIds([{ domain: ['light'] }], child as never),
        ).toMatchObject({
            device: ['out', 'strip'],
            // the child has its own area, so the parent's doesn't reach it
            area: ['office'],
            label: ['device', 'area'],
        });
    });

    it('keeps entities that report no device class', () => {
        expect(entities([{ device_class: ['humidity'] }], registries)).toEqual([
            'light.desk',
            'light.unregistered',
        ]);
    });

    it.each([
        ['any of the features', [0b0010, 0b0100], ['light.desk']],
        ['none of the features', [0b0100], []],
        ['all of a nested group', [[0b1000, 0b0010]], ['light.desk']],
        ['part of a nested group', [[0b1000, 0b0100]], []],
    ])('matches %s', (_, supported_features, lights) => {
        expect(
            entities(
                [{ domain: ['light'], supported_features }],
                registries,
            )?.filter((id) => id === 'light.desk'),
        ).toEqual(lights);
    });
});
