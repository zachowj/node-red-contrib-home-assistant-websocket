import { afterEach, describe, expect, it, vi } from 'vitest';

import { IntegrationState } from '../../../../src/common/integration/Integration';
import { ClientEvent } from '../../../../src/homeAssistant/Websocket';
import eventsStateNode from '../../../../src/nodes/events-state';
import triggerStateNode from '../../../../src/nodes/trigger-state';
import { entity } from '../../../helpers/controllerTestUtils';
import {
    closeAllNodes,
    fixtureConfig,
    RuntimeNode,
    SERVER_ID,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';
import {
    createWatchedEntitiesHarness,
    flush,
    watching,
} from '../../../helpers/watchedEntitiesHarness';

setupNodeHarnessGlobals();

const harness = (type: string, constructor: (this: any, config: any) => void) =>
    createWatchedEntitiesHarness({
        config: (overrides) =>
            fixtureConfig(type, `${type}-default`, {
                server: SERVER_ID,
                ...watching({ entity: ['light.hall'], regex: ['['] }),
                ...overrides,
            }),
        constructor,
        states: { 'light.hall': entity('light.hall', 'on') },
    });
const eventsState = harness('events-state', eventsStateNode);
const triggerState = harness('trigger-state', triggerStateNode);

const configError = {
    fill: 'red',
    shape: 'ring',
    text: expect.stringMatching(/^error (?!registering)/),
};
const disabled = {
    fill: 'grey',
    shape: 'dot',
    text: 'home-assistant.status.disabled',
};
const connection = (fill: string, name: string) => ({
    fill,
    shape: 'ring',
    text: `home-assistant.status.${name}`,
});

const shown = (node: RuntimeNode) => node.status.mock.lastCall?.[0];

// Builds the node with its enabled state still loading. The entity it is
// exposed as can register with Home Assistant.
function deployLoading(
    { setupLoading }: ReturnType<typeof harness>,
    exposeAsEntityConfig: string,
    enabled = true,
) {
    const result = setupLoading({ enabled, exposeAsEntityConfig });
    vi.spyOn(result.websocket, 'subscribeMessage').mockResolvedValue(
        async () => {},
    );
    return result;
}

afterEach(async () => {
    await closeAllNodes();
    vi.restoreAllMocks();
});

describe.each([
    ['events-state exposed as an entity', eventsState, 'webhook-switch'],
    ['trigger-state', triggerState, ''],
    ['trigger-state exposed as an entity', triggerState, 'webhook-switch'],
])(
    'invalid regex status of %s, while the enabled state loads',
    (_name, nodeHarness, exposeAsEntityConfig) => {
        it('shows the error once the node is known to be enabled', async function () {
            const { load, node } = deployLoading(
                nodeHarness,
                exposeAsEntityConfig,
            );

            await load();

            expect(shown(node)).toEqual(configError);
        });

        it('shows the error when Home Assistant connected meanwhile', async function () {
            const { eventBus, load, node } = deployLoading(
                nodeHarness,
                exposeAsEntityConfig,
            );
            eventBus.emit(ClientEvent.Open);
            eventBus.emit(ClientEvent.Running);

            await load();

            expect(shown(node)).toEqual(configError);
        });

        it('shows disabled when the node turns out to be disabled', async function () {
            const { eventBus, load, node } = deployLoading(
                nodeHarness,
                exposeAsEntityConfig,
                false,
            );

            await load();
            expect(shown(node)).toEqual(disabled);

            eventBus.emit(ClientEvent.Running);
            await flush();
            expect(shown(node)).toEqual(disabled);
        });
    },
);

describe.each([
    ['events-state', eventsState, ''],
    ['events-state exposed as an entity', eventsState, 'webhook-switch'],
    ['trigger-state', triggerState, ''],
    ['trigger-state exposed as an entity', triggerState, 'webhook-switch'],
])('invalid regex status of %s', (_name, nodeHarness, exposeAsEntityConfig) => {
    async function deploy() {
        const result = deployLoading(nodeHarness, exposeAsEntityConfig);
        await result.load();
        const show = async (event: ClientEvent, ...args: unknown[]) => {
            result.eventBus.emit(event, ...args);
            await flush();
            return shown(result.node);
        };
        return { ...result, show };
    }

    it('replaces only the healthy statuses of a reconnect', async function () {
        const { show } = await deploy();

        expect(await show(ClientEvent.Close)).toEqual(
            connection('red', 'disconnected'),
        );
        expect(await show(ClientEvent.Connecting)).toEqual(
            connection('yellow', 'connecting'),
        );
        expect(await show(ClientEvent.Error)).toEqual(
            connection('red', 'error'),
        );
        expect(await show(ClientEvent.Open)).toEqual(configError);
        expect(await show(ClientEvent.Running)).toEqual(configError);
        // An exposed entity registers again
        expect(
            await show(ClientEvent.Integration, IntegrationState.Loaded),
        ).toEqual(configError);
    });

    it('gives way to a later status of the node', async function () {
        const { eventBus, node, show } = await deploy();
        const change = {
            event_type: 'state_changed',
            entity_id: 'light.hall',
            event: {
                entity_id: 'light.hall',
                old_state: entity('light.hall', 'off'),
                new_state: entity('light.hall', 'on'),
            },
        };

        eventBus.emit('ha_events:state_changed:light.hall', change);
        await flush();
        expect(shown(node).text).toMatch(/^on\b/);

        expect(await show(ClientEvent.Running)).toEqual(configError);
    });
});
