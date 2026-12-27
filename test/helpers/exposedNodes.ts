import { expect, vi } from 'vitest';

import { TriggerPayload } from '../../src/common/integration/BidirectionalEntityIntegration';
import { HaEvent } from '../../src/homeAssistant';
import WebsocketAPI, { ClientEvent } from '../../src/homeAssistant/Websocket';
import binarySensorNode from '../../src/nodes/binary-sensor';
import deviceNode from '../../src/nodes/device';
import eventsAllNode from '../../src/nodes/events-all';
import eventsCalendarNode from '../../src/nodes/events-calendar';
import eventsStateNode from '../../src/nodes/events-state';
import numberNode from '../../src/nodes/number';
import pollStateNode from '../../src/nodes/poll-state';
import selectNode from '../../src/nodes/select';
import sensorNode from '../../src/nodes/sensor';
import sentenceNode from '../../src/nodes/sentence';
import tagNode from '../../src/nodes/tag';
import textNode from '../../src/nodes/text';
import timeNode from '../../src/nodes/time';
import timeEntityNode from '../../src/nodes/time-entity';
import triggerStateNode from '../../src/nodes/trigger-state';
import webhookNode from '../../src/nodes/webhook';
import zoneNode from '../../src/nodes/zone';
import { entity } from './controllerTestUtils';
import {
    buildNode,
    createEntityConfig,
    createServer,
    fixtureConfig,
    SERVER_ID,
} from './nodeHarness';
import { flush } from './watchedEntitiesHarness';

export interface ExposedNodeKind {
    name: string;
    /** The node's e2e fixture: file and node id */
    fixture: [file: string, id: string];
    constructor: (this: any, config: any) => void;
    overrides?: Record<string, any>;
    /** The entity a value entity node listens to, from the same fixture */
    entityConfig?: string;
}

/** Every kind of exposed node. Add a row here for a new one. */
export const exposedNodeKinds: ExposedNodeKind[] = [
    {
        name: 'events: state',
        fixture: ['events-state', 'events-state-default'],
        constructor: eventsStateNode,
    },
    {
        name: 'events: all',
        fixture: ['events-all', 'events-all-default'],
        constructor: eventsAllNode,
    },
    {
        name: 'events: calendar',
        fixture: ['events-calendar', 'events-calendar-default'],
        constructor: eventsCalendarNode,
    },
    {
        name: 'poll state',
        fixture: ['poll-state', 'poll-state-default'],
        constructor: pollStateNode,
    },
    {
        name: 'time',
        fixture: ['time', 'time-default'],
        constructor: timeNode,
    },
    {
        name: 'zone',
        fixture: ['zone', 'zone-default'],
        constructor: zoneNode,
    },
    { name: 'tag', fixture: ['tag', 'tag-lists'], constructor: tagNode },
    {
        name: 'webhook',
        fixture: ['webhook', 'webhook-default'],
        constructor: webhookNode,
    },
    {
        name: 'trigger-state',
        fixture: ['trigger-state', 'trigger-state-default'],
        constructor: triggerStateNode,
    },
    {
        name: 'device (trigger)',
        fixture: ['device', 'device-default'],
        constructor: deviceNode,
        overrides: { event: { platform: 'device', type: 'turned_on' } },
    },
    {
        name: 'sentence (trigger)',
        fixture: ['sentence', 'sentence-list'],
        constructor: sentenceNode,
    },
    {
        name: 'number (listen)',
        fixture: ['number', 'number-default'],
        constructor: numberNode,
        entityConfig: 'number-entity',
    },
    {
        name: 'select (listen)',
        fixture: ['select', 'select-default'],
        constructor: selectNode,
        entityConfig: 'select-entity',
    },
    {
        name: 'text (listen)',
        fixture: ['text', 'text-default'],
        constructor: textNode,
        entityConfig: 'text-entity',
    },
    {
        name: 'time entity (listen)',
        fixture: ['time-entity', 'time-entity-default'],
        constructor: timeEntityNode,
        entityConfig: 'time-entity-entity',
    },
    {
        name: 'sensor (listen)',
        fixture: ['sensor', 'sensor-listen'],
        constructor: sensorNode,
        entityConfig: 'sensor-entity',
    },
    {
        name: 'binary sensor (listen)',
        fixture: ['sensor', 'binary-sensor-listen'],
        constructor: binarySensorNode,
        entityConfig: 'binary-sensor-entity',
    },
];

// The entities the fixtures use. The time node needs a date for its state.
const states = () => ({
    'sensor.kitchen_temperature': entity(
        'sensor.kitchen_temperature',
        '2099-01-01T00:00:00Z',
    ),
    'calendar.family': entity('calendar.family', 'off'),
    'person.alex': entity('person.alex', 'home'),
    'zone.home': entity('zone.home', '1'),
});

/** What registers with Home Assistant: the node's switch, or the node itself */
export type Registrant = 'switch' | 'own';

export interface RegistrationControls {
    /** Home Assistant's reply to a registration that is waiting for one */
    reply: (
        registrant: Registrant,
        result: 'succeed' | 'fail',
    ) => Promise<void>;
    /** Emits a connection event */
    emit: (event: ClientEvent, ...args: unknown[]) => Promise<void>;
}

// Stored enabled states outlive a test, so each gets its own switch
let switches = 0;

/**
 * Builds a node of a kind through its constructor, exposed as a real switch
 * entity config node that is registered with a fake Home Assistant connection.
 */
export async function buildExposedNode(
    { fixture, constructor, overrides, entityConfig }: ExposedNodeKind,
    config: Record<string, any> = {},
    {
        beforeNode,
        holdReplies = false,
    }: {
        /** Runs once the switch exists, before the node is built */
        beforeNode?: (setup: RegistrationControls) => Promise<void>;
        /** Leave registrations waiting for `reply` */
        holdReplies?: boolean;
    } = {},
) {
    const server = createServer(states());
    const switchId = `exposed-switch-${++switches}`;
    const waiting = new Map<Registrant, PromiseWithResolvers<any>>();
    const subscribe = vi
        .spyOn(server.websocket, 'subscribeMessage')
        .mockImplementation(async (_handler, payload) => {
            if (!holdReplies) return async () => {};
            const reply = Promise.withResolvers<any>();
            const isSwitch = (payload as any).node_id === switchId;
            waiting.set(isSwitch ? 'switch' : 'own', reply);
            return reply.promise;
        });
    const controls: RegistrationControls = {
        reply: async (registrant, result) => {
            const reply = waiting.get(registrant);
            if (!reply) throw new Error(`${registrant} is not registering`);
            waiting.delete(registrant);
            if (result === 'fail') reply.reject(new Error('Nope'));
            else reply.resolve(async () => {});
            await flush();
        },
        emit: async (event, ...args) => {
            server.eventBus.emit(event, ...args);
            await flush();
        },
    };
    const switchNode = createEntityConfig('webhook', 'webhook-switch', {
        id: switchId,
    });
    if (entityConfig) createEntityConfig(fixture[0], entityConfig);
    await flush();
    await beforeNode?.(controls);
    const node = buildNode(
        constructor,
        fixtureConfig(...fixture, {
            server: SERVER_ID,
            exposeAsEntityConfig: switchId,
            ...(entityConfig && { entityConfig }),
            ...overrides,
            ...config,
        }),
    );
    await flush();

    // Home Assistant sends the switch's events over its latest subscription
    const fromHomeAssistant = async (event: Record<string, unknown>) => {
        const [handler] = subscribe.mock.calls.findLast(
            ([, payload]) => (payload as any).node_id === switchId,
        ) as Parameters<WebsocketAPI['subscribeMessage']>;
        handler(event as never);
        await flush();
    };

    return {
        ...server,
        ...controls,
        node,
        switchNode,
        subscribe,
        /** Turns the switch on or off in Home Assistant */
        turnSwitch: (state: boolean) =>
            fromHomeAssistant({ type: HaEvent.StateChanged, state }),
        /** Triggers the node from Home Assistant */
        trigger: (data: TriggerPayload) =>
            fromHomeAssistant({ type: HaEvent.AutomationTriggered, data }),
    };
}

export const exposedNodeKind = (name: string): ExposedNodeKind => {
    const kind = exposedNodeKinds.find((row) => row.name === name);
    if (!kind) throw new Error(`No exposed node kind ${name}`);
    return kind;
};

/** The status a node shows */
export const shownStatus = (node: { status: any }) =>
    node.status.mock.lastCall?.[0];

export const disabledStatus = {
    fill: 'grey',
    shape: 'dot',
    text: 'home-assistant.status.disabled',
};

export const registrationFailedStatus = {
    fill: 'red',
    shape: 'ring',
    text: expect.stringMatching(/^error registering/),
};

export const registeredStatus = {
    fill: 'green',
    shape: 'dot',
    text: expect.stringMatching(/^registered/),
};

export const connectionStatus = (fill: string, name: string) => ({
    fill,
    shape: 'ring',
    text: `home-assistant.status.${name}`,
});
