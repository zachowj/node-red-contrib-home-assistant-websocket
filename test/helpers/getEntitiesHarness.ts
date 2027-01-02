// Get entities on a small seeded house
import { migrate, NodeType } from '@ha-websocket/migrations';
import { vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../src/common/controllers/helpers';
import InputService from '../../src/common/services/InputService';
import Status from '../../src/common/status/Status';
import { TypedInputTypes as T } from '../../src/const';
import {
    GetEntitiesNode,
    inputs,
    inputSchema,
} from '../../src/nodes/get-entities';
import GetEntitiesController from '../../src/nodes/get-entities/GetEntitiesController';
import { NodeMessage } from '../../src/types/nodes';
import { entity, seed } from './controllerTestUtils';
import { FakeOutputNode } from './outputPropertiesHarness';

// Two floors, an area on each, and entities that find their area in
// different ways
export function seedHouse() {
    const { homeAssistant, websocket } = seed({
        // Area from its device: bedroom, upstairs
        'light.bedroom': entity('light.bedroom', 'on', { brightness: 200 }),
        // Its own area overrides the device's: kitchen, ground
        'light.kitchen': entity('light.kitchen', 'off'),
        // Area from its device: kitchen, ground
        'sensor.fridge': entity('sensor.fridge', '4', {
            unit_of_measurement: '°C',
        }),
        // Registry entry with no device or area
        'switch.loose': entity('switch.loose', 'on'),
        // No registry entry
        'sun.sun': entity('sun.sun', 'above_horizon'),
    });
    websocket.floors = [
        { floor_id: 'ground', name: 'Ground', level: 0 },
        { floor_id: 'upstairs', name: 'Upstairs', level: 1 },
    ] as never;
    websocket.areas = [
        {
            area_id: 'kitchen',
            name: 'Kitchen',
            floor_id: 'ground',
            aliases: ['cooking'],
            labels: ['food'],
        },
        {
            area_id: 'bedroom',
            name: 'Bedroom',
            floor_id: 'upstairs',
            aliases: [],
            labels: [],
        },
    ] as never;
    websocket.devices = [
        {
            id: 'lamp',
            name: 'Lamp',
            name_by_user: null,
            manufacturer: 'Ikea',
            area_id: 'bedroom',
            labels: ['lighting'],
        },
        {
            id: 'fridge',
            name: 'Fridge',
            name_by_user: 'Fridge sensor',
            manufacturer: 'Aqara',
            area_id: 'kitchen',
            labels: [],
        },
    ] as never;
    websocket.labels = [
        { label_id: 'lighting', name: 'Lighting' },
        { label_id: 'food', name: 'Food' },
        { label_id: 'night', name: 'Night' },
    ] as never;
    const registry: Record<string, Record<string, unknown>> = {
        'light.bedroom': { device_id: 'lamp', labels: ['night'] },
        'light.kitchen': { device_id: 'lamp', area_id: 'kitchen', labels: [] },
        'sensor.fridge': { device_id: 'fridge', labels: [] },
        'switch.loose': { labels: [] },
    };
    websocket.entities = new Map(
        Object.entries(registry).map(([entityId, entry]) => [
            entityId,
            { entity_id: entityId, ...entry } as never,
        ]),
    );

    return { homeAssistant, websocket };
}

/** `rules` are saved ones, which the node gets as they are migrated. */
export function createGetEntities({
    rules = [],
    ...config
}: Record<string, unknown> = {}) {
    const node = new FakeOutputNode({
        name: 'get entities',
        server: 'server_1',
        version: 3,
        conditions: migrate({
            type: NodeType.GetEntities,
            version: 2,
            upgradeNotices: [],
            rules,
        } as never).conditions,
        outputType: 'array',
        outputEmptyResults: false,
        outputLocationType: T.Message,
        outputLocation: 'payload',
        outputResultsCount: 1,
        ...config,
    });
    const { homeAssistant, websocket } = seedHouse();
    const deps = createControllerDependencies(node as any, homeAssistant);
    const status = mock<Status>();
    // eslint-disable-next-line no-new
    new GetEntitiesController({
        ...deps,
        haBooleans: ['on', 'yes'],
        inputService: new InputService({
            inputs,
            nodeConfig: node.config as any,
            schema: inputSchema,
        }),
        node: node as unknown as GetEntitiesNode,
        status,
    });

    return { deps, node, status, websocket };
}

export async function sendInput(
    node: FakeOutputNode,
    message: NodeMessage = {},
) {
    const send = vi.fn();
    const done = vi.fn();
    const [handler] = node.listeners('input') as ((
        ...args: unknown[]
    ) => Promise<void>)[];
    await handler(message, send, done);
    return { send, done };
}

export const ids = (states: { entity_id: string }[]) =>
    states.map((state) => state.entity_id);
