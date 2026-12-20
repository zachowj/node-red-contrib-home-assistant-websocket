import EventEmitter from 'events';
import { HassEntityState } from 'home-assistant-js-websocket';
import jsonata, { Expression } from 'jsonata';
import { Node, NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import JSONataService from '../../../../src/common/services/JSONataService';
import { setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import Websocket, {
    WebsocketConfig,
} from '../../../../src/homeAssistant/Websocket';
import {
    HassArea,
    HassDevice,
    HassEntityRegistryEntry,
} from '../../../../src/types/home-assistant';

const area = (id: string) => ({ area_id: id, name: `${id} name` }) as HassArea;

const kitchen = area('kitchen');
const garage = area('garage');
const attic = area('attic');

const oven = {
    id: 'oven_id',
    name: 'Oven',
    area_id: 'kitchen',
} as HassDevice;
const hub = {
    id: 'hub_id',
    name: 'Hub',
    name_by_user: 'My hub',
} as HassDevice;
const lostDevice = {
    id: 'lost_id',
    name: 'Lost',
    area_id: 'deleted_area',
} as HassDevice;
const emptyDevice = { id: 'empty_id', name: 'Empty' } as HassDevice;

const entry = (
    entityId: string,
    deviceId: string | null,
    areaId: string | null,
) =>
    ({
        entity_id: entityId,
        device_id: deviceId,
        area_id: areaId,
    }) as HassEntityRegistryEntry;

const entries = [
    entry('light.kitchen', null, 'kitchen'),
    entry('sensor.oven', 'oven_id', null),
    // The entity has its own area, the same as its device's
    entry('sensor.oven_door', 'oven_id', 'kitchen'),
    // The device is in the kitchen, but the entity has its own area
    entry('sensor.oven_remote', 'oven_id', 'garage'),
    // The entity's own area no longer exists
    entry('sensor.oven_stale', 'oven_id', 'deleted_area'),
    entry('sensor.hub', 'hub_id', null),
    entry('sensor.lost', 'lost_id', null),
    entry('sensor.orphan', 'deleted_device', null),
    entry('sun.sun', null, null),
    // In the registry but without a state, like a disabled entity
    entry('sensor.oven_disabled', 'oven_id', null),
    entry('light.kitchen_disabled', null, 'kitchen'),
];

const states = Object.fromEntries(
    entries
        .map(({ entity_id: entityId }) => entityId)
        .filter((entityId) => !entityId.endsWith('_disabled'))
        .map((entityId) => [
            entityId,
            { entity_id: entityId, state: 'on' } as HassEntityState,
        ]),
);

const entityIds = (entities: HassEntityState[]) =>
    entities.map(({ entity_id: entityId }) => entityId);

describe('JSONataService area and device functions', () => {
    let service: JSONataService;

    beforeEach(() => {
        const RED = mockDeep<NodeAPI>();
        RED.util.prepareJSONataExpression.mockImplementation(
            (value) => jsonata(value) as any,
        );
        RED.util.evaluateJSONataExpression.mockImplementation(
            (expression, message, callback) => {
                (expression as unknown as Expression).evaluate(message).then(
                    (result) => callback?.(null, result),
                    (error) => callback?.(error, undefined),
                );
            },
        );
        setRED(RED);

        const websocket = new Websocket(
            mock<WebsocketConfig>(),
            new EventEmitter(),
        );
        websocket.areas = [kitchen, garage, attic];
        websocket.devices = [oven, hub, lostDevice, emptyDevice];
        websocket.entities = new Map(entries.map((e) => [e.entity_id, e]));
        websocket.states = states;
        service = new JSONataService({
            node: mock<Node>(),
            homeAssistant: { websocket } as HomeAssistant,
        });
    });

    describe('$areas()', () => {
        it('returns every area without a lookup', async () => {
            expect(await service.evaluate('$areas()')).toEqual([
                kitchen,
                garage,
                attic,
            ]);
        });

        it.each([
            ['an area id', 'garage', garage],
            ['an entity with an area', 'light.kitchen', kitchen],
            ['an entity whose device has an area', 'sensor.oven', kitchen],
            [
                'an entity with a different area from its device',
                'sensor.oven_remote',
                garage,
            ],
            [
                'an entity whose own area was deleted, using its device',
                'sensor.oven_stale',
                kitchen,
            ],
            ['a device id', 'oven_id', kitchen],
        ])('finds the area of %s', async (_name, lookup, expected) => {
            expect(await service.evaluate(`$areas("${lookup}")`)).toEqual(
                expected,
            );
        });

        it.each([
            ['an entity without an area or device', 'sun.sun'],
            ['an entity whose device has no area', 'sensor.hub'],
            ["an entity whose device's area was deleted", 'sensor.lost'],
            ['an entity whose device was deleted', 'sensor.orphan'],
            ['a device without an area', 'hub_id'],
            ['a device whose area was deleted', 'lost_id'],
            ['an unknown entity', 'light.unknown'],
            ['an unknown id', 'unknown'],
            ['an area name', 'kitchen name'],
        ])('returns nothing for %s', async (_name, lookup) => {
            expect(
                await service.evaluate(`$areas("${lookup}")`),
            ).toBeUndefined();
        });
    });

    describe('$areaDevices()', () => {
        it('returns the devices in the area', async () => {
            expect(await service.evaluate('$areaDevices("kitchen")')).toEqual([
                oven,
            ]);
        });

        it.each(['attic', 'unknown', 'deleted_area'])(
            'returns an empty list for %s',
            async (areaId) => {
                expect(
                    await service.evaluate(`$areaDevices("${areaId}")`),
                ).toEqual([]);
            },
        );
    });

    describe('$areaEntities()', () => {
        it('returns entities in the area directly or through their device', async () => {
            const result = await service.evaluate('$areaEntities("kitchen")');

            expect(entityIds(result)).toEqual(
                expect.arrayContaining(['light.kitchen', 'sensor.oven']),
            );
            expect(result).toContainEqual(states['light.kitchen']);
        });

        it('returns an entity once when its own area is the same as its device', async () => {
            const result = entityIds(
                await service.evaluate('$areaEntities("kitchen")'),
            );

            expect(result.filter((id) => id === 'sensor.oven_door')).toEqual([
                'sensor.oven_door',
            ]);
        });

        it("uses an entity's own area instead of its device's", async () => {
            const inKitchen = await service.evaluate(
                '$areaEntities("kitchen")',
            );
            const inGarage = await service.evaluate('$areaEntities("garage")');

            expect(entityIds(inKitchen)).not.toContain('sensor.oven_remote');
            expect(entityIds(inGarage)).toEqual(['sensor.oven_remote']);
        });

        it('leaves out entities without a state', async () => {
            const result = entityIds(
                await service.evaluate('$areaEntities("kitchen")'),
            );

            expect(result).not.toContain('sensor.oven_disabled');
            expect(result).not.toContain('light.kitchen_disabled');
        });

        it.each(['attic', 'unknown', 'deleted_area'])(
            'returns an empty list for %s',
            async (areaId) => {
                expect(
                    await service.evaluate(`$areaEntities("${areaId}")`),
                ).toEqual([]);
            },
        );
    });

    describe('$device()', () => {
        it.each([
            ['an entity id', 'sensor.oven', oven],
            ['its name', 'Oven', oven],
            ['the name set by the user', 'My hub', hub],
            ['its original name after a rename', 'Hub', hub],
        ])('finds a device by %s', async (_name, lookup, expected) => {
            expect(await service.evaluate(`$device("${lookup}")`)).toEqual(
                expected,
            );
        });

        it.each([
            ['an entity without a device', 'sun.sun'],
            ['an entity whose device was deleted', 'sensor.orphan'],
            ['an unknown name', 'Unknown'],
            ['a device id', 'oven_id'],
        ])('returns nothing for %s', async (_name, lookup) => {
            expect(
                await service.evaluate(`$device("${lookup}")`),
            ).toBeUndefined();
        });
    });

    describe('$deviceEntities()', () => {
        it('returns the states of every entity on the device, whatever its area', async () => {
            expect(
                await service.evaluate('$deviceEntities("oven_id")'),
            ).toEqual([
                states['sensor.oven'],
                states['sensor.oven_door'],
                states['sensor.oven_remote'],
                states['sensor.oven_stale'],
            ]);
        });

        it.each([
            ['a device without entities', 'empty_id'],
            ['a deleted device', 'deleted_device'],
        ])('returns an empty list for %s', async (_name, deviceId) => {
            expect(
                await service.evaluate(`$deviceEntities("${deviceId}")`),
            ).toEqual([]);
        });
    });
});
