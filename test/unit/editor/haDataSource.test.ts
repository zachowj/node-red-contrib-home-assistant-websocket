/* eslint-disable camelcase -- Home Assistant's wire format */
import {
    getHaDataSource,
    setHaDataSource,
} from '@ha-websocket/editor-components/ha-data-source';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import {
    updateAreas,
    updateDevices,
    updateEntities,
    updateEntity,
    updateEntityRegistry,
    updateFloors,
    updateLabels,
    updateServices,
} from '../../../src/editor/data';
import { registerHaDataSource } from '../../../src/editor/haDataSource';

const configNodes: Record<string, Record<string, string>> = {
    ids: { entitySelector: 'id', deviceSelector: 'friendlyName' },
};

const entity = (entity_id: string) => ({
    entity_id,
    state: 'on',
    attributes: {},
});

beforeAll(() => {
    vi.stubGlobal('RED', {
        nodes: { node: (id: string) => configNodes[id] },
    });
    registerHaDataSource();
});

afterEach(() => vi.clearAllMocks());

const source = () => getHaDataSource()!;

describe('editor HA data source', () => {
    it('has nothing for a server until data arrives', () => {
        expect(source().get('empty', 'entities')).toBeUndefined();
        expect(source().get('empty', 'areas')).toBeUndefined();
    });

    it.each([
        ['areas', updateAreas, [{ area_id: 'a', name: 'A' }]],
        ['devices', updateDevices, [{ id: 'd' }]],
        ['floors', updateFloors, [{ floor_id: 'f', name: 'F' }]],
        ['labels', updateLabels, [{ label_id: 'l', name: 'L' }]],
        ['entities', updateEntities, { 'light.a': entity('light.a') }],
        ['entityRegistry', updateEntityRegistry, [{ id: 'r' }]],
        ['services', updateServices, { light: {} }],
    ] as const)('reads %s and says when they arrive', (kind, update, data) => {
        const cb = vi.fn();
        const other = vi.fn();
        source().subscribe('s1', kind, cb);
        source().subscribe('s2', kind, other);

        (update as (topic: string, data: unknown) => void)(
            `homeassistant/${kind}/s1`,
            data,
        );

        expect(source().get('s1', kind)).toEqual(data);
        expect(cb).toHaveBeenCalledTimes(1);
        expect(other).not.toHaveBeenCalled();
    });

    it('says once per entity delta that entities changed', () => {
        const cb = vi.fn();
        source().subscribe('delta', 'entities', cb);
        updateEntities('homeassistant/entities/delta', {});
        cb.mockClear();

        updateEntity('homeassistant/entity/delta', [
            entity('light.a'),
            entity('light.b'),
        ]);

        expect(cb).toHaveBeenCalledTimes(1);
        expect(Object.keys(source().get('delta', 'entities')!)).toEqual([
            'light.a',
            'light.b',
        ]);
    });

    it('drops an entity that a delta reports as removed', () => {
        updateEntities('homeassistant/entities/removed', {
            'light.a': entity('light.a'),
            'light.b': entity('light.b'),
        });

        // a removed entity arrives without a state
        updateEntity('homeassistant/entity/removed', [
            { entity_id: 'light.a', attribute_names: [], attributes: {} },
        ] as any);

        expect(Object.keys(source().get('removed', 'entities')!)).toEqual([
            'light.b',
        ]);
    });

    it('has no entities until the snapshot, whatever deltas came first', () => {
        updateEntity('homeassistant/entity/early', [entity('light.a')]);
        expect(source().get('early', 'entities')).toBeUndefined();

        updateEntities('homeassistant/entities/early', {
            'light.b': entity('light.b'),
        });
        expect(Object.keys(source().get('early', 'entities')!)).toEqual([
            'light.b',
        ]);
    });

    it('stops calling after unsubscribe', () => {
        const cb = vi.fn();
        const unsubscribe = source().subscribe('gone', 'areas', cb);

        unsubscribe();
        updateAreas('homeassistant/areas/gone', []);

        expect(cb).not.toHaveBeenCalled();
    });

    it('lists the property paths of one entity, or of all of them', () => {
        updateEntities('homeassistant/entities/paths', {
            'light.a': {
                ...entity('light.a'),
                attributes: { brightness: 1 },
            },
            'light.b': entity('light.b'),
        });
        const all = ['entity_id', 'state', 'attributes.brightness'];

        expect(source().properties('paths', 'light.b')).toEqual([
            'attributes',
            'entity_id',
            'state',
        ]);
        // an id the server doesn't have, such as a half-typed one
        for (const id of [undefined, '', 'light']) {
            expect(source().properties('paths', id)).toEqual(
                expect.arrayContaining(all),
            );
        }
    });

    it('has no property paths until the entities snapshot', () => {
        updateEntity('homeassistant/entity/nopaths', [entity('light.a')]);

        expect(source().properties('nopaths')).toBeUndefined();
    });

    it('supplies the id-or-name setting of the server config', () => {
        expect(source().displayMode('ids', 'entity')).toBe('id');
        expect(source().displayMode('ids', 'device')).toBe('friendlyName');
        // a server the editor doesn't know shows names
        expect(source().displayMode('nope', 'entity')).toBe('friendlyName');
    });

    it('is registered for every bundle on the page', () => {
        const registered = source();
        setHaDataSource(undefined);
        expect(getHaDataSource()).toBeUndefined();
        setHaDataSource(registered);
    });
});
