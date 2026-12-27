import EventEmitter from 'events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import ClientEvents from '../../../../src/common/events/ClientEvents';
import { NodeEvent } from '../../../../src/common/events/Events';
import JSONataService from '../../../../src/common/services/JSONataService';
import NodeRedContextService from '../../../../src/common/services/NodeRedContextService';
import TypedInputService from '../../../../src/common/services/TypedInputService';
import Status from '../../../../src/common/status/Status';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import { ClientEvent } from '../../../../src/homeAssistant/Websocket';
import { EventsAllNode, HA_CLIENT } from '../../../../src/nodes/events-all';
import { startListeners } from '../../../../src/nodes/events-all/events';
import EventsAllController from '../../../../src/nodes/events-all/EventsAllController';
import { fakeExposedNode } from '../../../helpers/controllerTestUtils';

/** Starts the node's real listeners on an event bus. */
function startNode(eventType: string) {
    const eventBus = new EventEmitter();
    const nodeEvents = new EventEmitter();
    const node = mock<EventsAllNode>({ id: 'events-all' });
    node.on.mockImplementation((event: string, listener: any) => {
        nodeEvents.on(event, listener);
        return node;
    });
    node.config = {
        id: 'events-all',
        name: '',
        z: 'flow',
        type: 'server-events',
        version: 3,
        eventType,
        eventData: '',
        waitForRunning: true,
        outputProperties: [],
        exposeAsEntityConfig: '',
    };
    const homeAssistant = mockDeep<HomeAssistant>({
        eventsList: {},
        isConnected: false,
    });
    const controller = new EventsAllController({
        node,
        homeAssistant,
        jsonataService: mock<JSONataService>(),
        nodeRedContextService: mock<NodeRedContextService>(),
        typedInputService: mock<TypedInputService>(),
        exposedNode: fakeExposedNode(mock<Status>()),
    });
    const clientEvents = new ClientEvents({ node, emitter: eventBus });
    startListeners(clientEvents, controller, homeAssistant, node);

    return { controller, eventBus, node, nodeEvents };
}

/** Lets the listeners, which are async, finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

const clientEventOutputs: [ClientEvent, string][] = [
    [ClientEvent.Connecting, 'connecting'],
    [ClientEvent.Open, 'connected'],
    [ClientEvent.Close, 'disconnected'],
    [ClientEvent.StatesLoaded, 'states_loaded'],
    [ClientEvent.ServicesLoaded, 'services_loaded'],
    [ClientEvent.Running, 'running'],
    [ClientEvent.Ready, 'ready'],
];

describe('events: all client events', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe.each([
        ['home_assistant_client', HA_CLIENT],
        ['all events', ''],
    ])('listening for %s', (_name, eventType) => {
        it.each(clientEventOutputs)(
            'outputs %s as %s',
            async (event, payload) => {
                const { eventBus, node } = startNode(eventType);

                eventBus.emit(event);
                await settle();

                expect(node.send).toHaveBeenCalledExactlyOnceWith({
                    event_type: HA_CLIENT,
                    topic: `${HA_CLIENT}:${payload}`,
                    payload,
                    data: undefined,
                });
            },
        );

        it('outputs an error with its message', async () => {
            const { eventBus, node } = startNode(eventType);

            eventBus.emit(ClientEvent.Error, new Error('lost'));
            await settle();

            expect(node.send).toHaveBeenCalledExactlyOnceWith({
                event_type: HA_CLIENT,
                topic: `${HA_CLIENT}:error`,
                payload: 'error',
                data: 'lost',
            });
        });
    });

    it('outputs each reconnect in order', async () => {
        const { eventBus, node } = startNode(HA_CLIENT);

        eventBus.emit(ClientEvent.Close);
        eventBus.emit(ClientEvent.Connecting);
        eventBus.emit(ClientEvent.Connecting);
        eventBus.emit(ClientEvent.Open);
        await settle();

        expect(
            node.send.mock.calls.map(([message]) => (message as any).payload),
        ).toEqual(['disconnected', 'connecting', 'connecting', 'connected']);
    });

    it.each([...clientEventOutputs.map(([event]) => event), ClientEvent.Error])(
        'ignores %s when listening for another event type',
        async (event) => {
            const { eventBus, node } = startNode('state_changed');

            eventBus.emit(event, new Error('lost'));
            await settle();

            expect(node.send).not.toHaveBeenCalled();
        },
    );

    it('outputs nothing while disabled', async () => {
        const { controller, eventBus, node } = startNode(HA_CLIENT);
        vi.spyOn(controller, 'isEnabled', 'get').mockReturnValue(false);

        eventBus.emit(ClientEvent.Close);
        await settle();

        expect(node.send).not.toHaveBeenCalled();
    });

    it('outputs nothing after the node closes', async () => {
        const { eventBus, node, nodeEvents } = startNode(HA_CLIENT);

        nodeEvents.emit(NodeEvent.Close, false, vi.fn());
        eventBus.emit(ClientEvent.Close);
        await settle();

        expect(node.send).not.toHaveBeenCalled();
    });
});
