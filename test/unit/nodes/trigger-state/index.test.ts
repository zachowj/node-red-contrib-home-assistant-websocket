import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClientEvent } from '../../../../src/homeAssistant/Websocket';
import triggerStateNode from '../../../../src/nodes/trigger-state';
import { entity } from '../../../helpers/controllerTestUtils';
import {
    buildNode,
    closeAllNodes,
    createEntityConfig,
    createServer,
    fixtureConfig,
    RuntimeNode,
    SERVER_ID,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';

setupNodeHarnessGlobals();

const ENTITY_ID = 'sensor.kitchen_temperature';
const states = { [ENTITY_ID]: entity(ENTITY_ID, '21.5') };

function config(overrides: Record<string, any> = {}) {
    return fixtureConfig('trigger-state', 'trigger-state-default', {
        server: SERVER_ID,
        ...overrides,
    });
}

const testingMessage = {
    payload: {
        entity_id: ENTITY_ID,
        old_state: { state: '21' },
        new_state: { state: '22' },
    },
};

async function flush() {
    for (let i = 0; i < 5; i++) {
        await new Promise((resolve) => setImmediate(resolve));
    }
}

afterEach(async () => {
    await closeAllNodes();
});

describe('trigger-state node', function () {
    it('listens for state changes of each listed entity', function () {
        const { eventBus } = createServer(states);
        buildNode(
            triggerStateNode,
            config({
                entities: {
                    entity: [ENTITY_ID, 'light.kitchen'],
                    substring: [],
                    regex: [],
                },
            }),
        );

        expect(
            eventBus.listenerCount(`ha_events:state_changed:${ENTITY_ID}`),
        ).toBe(1);
        expect(
            eventBus.listenerCount('ha_events:state_changed:light.kitchen'),
        ).toBe(1);
        expect(eventBus.listenerCount('ha_events:state_changed')).toBe(0);
    });

    it.each([
        ['substring', { entity: [], substring: ['kitchen'], regex: [] }],
        ['regex', { entity: [ENTITY_ID], substring: [], regex: ['^sensor'] }],
    ])(
        'listens for every state change when a %s is set',
        function (_name, entities) {
            const { eventBus } = createServer(states);
            buildNode(triggerStateNode, config({ entities }));

            expect(eventBus.listenerCount('ha_events:state_changed')).toBe(1);
            expect(
                eventBus.listenerCount(`ha_events:state_changed:${ENTITY_ID}`),
            ).toBe(0);
        },
    );

    it('sets an error status and throws without entities', function () {
        createServer(states);
        const node = new RuntimeNode();

        expect(() =>
            triggerStateNode.call(
                node as any,
                config({
                    entities: { entity: [], substring: [], regex: [] },
                }) as any,
            ),
        ).toThrow('trigger-state.error.entity_required');
        expect(node.status).toHaveBeenCalledWith(
            expect.objectContaining({ fill: 'red', shape: 'ring' }),
        );
    });

    describe('with input enabled', function () {
        it('runs a testing message through the constraints', async function () {
            createServer(states);
            const node = buildNode(
                triggerStateNode,
                config({ enableInput: true }),
            );

            node.emit('input', testingMessage);

            await vi.waitFor(() => expect(node.send).toHaveBeenCalledOnce());
        });

        it('stops sending while disabled', async function () {
            createServer(states);
            const node = buildNode(
                triggerStateNode,
                config({ enableInput: true }),
            );

            node.emit('input', { payload: 'disable' });
            node.emit('input', testingMessage);
            await flush();
            expect(node.send).not.toHaveBeenCalled();

            node.emit('input', { payload: 'enable' });
            node.emit('input', testingMessage);
            await vi.waitFor(() => expect(node.send).toHaveBeenCalledOnce());
        });
    });

    it('ignores input when input is not enabled', async function () {
        createServer(states);
        const node = buildNode(triggerStateNode, config());

        node.emit('input', testingMessage);
        await flush();

        expect(node.send).not.toHaveBeenCalled();
    });

    describe('output initially', function () {
        it('sends the current states once Home Assistant is running', async function () {
            createServer(states);
            const node = buildNode(
                triggerStateNode,
                config({ outputInitially: true }),
            );

            await vi.waitFor(() => expect(node.send).toHaveBeenCalledOnce());
        });

        it('waits for the first connection when Home Assistant is not running yet', async function () {
            const { eventBus, websocket } = createServer(states);
            websocket.isHomeAssistantRunning = false;
            const node = buildNode(
                triggerStateNode,
                config({ outputInitially: true }),
            );
            await flush();
            expect(node.send).not.toHaveBeenCalled();

            websocket.isHomeAssistantRunning = true;
            eventBus.emit(ClientEvent.InitialConnectionReady);

            await vi.waitFor(() => expect(node.send).toHaveBeenCalledOnce());
        });

        it('waits for the state of the entity it is exposed as', async function () {
            createServer(states);
            createEntityConfig('webhook', 'webhook-switch');
            const node = buildNode(
                triggerStateNode,
                config({
                    outputInitially: true,
                    exposeAsEntityConfig: 'webhook-switch',
                }),
            );

            await vi.waitFor(() => expect(node.send).toHaveBeenCalledOnce());
        });

        it('sends nothing when the node is disabled', async function () {
            createServer(states);
            const node = buildNode(
                triggerStateNode,
                config({ outputInitially: true, enableInput: true }),
            );
            node.emit('input', { payload: 'disable' });
            await flush();

            expect(node.send).not.toHaveBeenCalled();
        });
    });
});
