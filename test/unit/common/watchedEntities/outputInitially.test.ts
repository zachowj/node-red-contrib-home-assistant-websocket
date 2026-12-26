import EventEmitter from 'events';
import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { IdSelectorType } from '../../../../src/common/const';
import ClientEvents from '../../../../src/common/events/ClientEvents';
import State from '../../../../src/common/State';
import Status from '../../../../src/common/status/Status';
import outputInitially from '../../../../src/common/watchedEntities/outputInitially';
import WatchedEntities from '../../../../src/common/watchedEntities/WatchedEntities';
import { ClientEvent } from '../../../../src/homeAssistant/Websocket';
import { entity, seed } from '../../../helpers/controllerTestUtils';
import {
    RuntimeNode,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';

setupNodeHarnessGlobals();

const flush = () => new Promise((resolve) => setImmediate(resolve));

function fakeState({
    closed = false,
    enabled = true,
    ready = Promise.resolve(),
} = {}) {
    return {
        ready,
        isClosed: () => closed,
        isEnabled: () => enabled,
    } as unknown as State;
}

function setup({
    running = true,
    state,
}: {
    running?: boolean;
    state?: State;
}) {
    const { homeAssistant, websocket } = seed({
        'light.a': entity('light.a', 'on'),
        'light.b': entity('light.b', 'off'),
        'light.c': entity('light.c', 'on'),
    });
    websocket.isHomeAssistantRunning = running;
    const node = new RuntimeNode();
    const emitter = new EventEmitter();
    const status = mock<Status>();
    const handler = vi.fn<(evt: any) => Promise<void>>().mockResolvedValue();
    const start = () =>
        outputInitially({
            clientEvents: new ClientEvents({ node: node as any, emitter }),
            entities: new WatchedEntities({
                [IdSelectorType.Entity]: ['light.b', 'light.a'],
                [IdSelectorType.Substring]: [],
                [IdSelectorType.Regex]: [],
            }),
            handler,
            homeAssistant,
            node: node as any,
            state,
            status,
        });

    return {
        emitter,
        handled: () => handler.mock.calls.map(([evt]) => evt.entity_id),
        handler,
        node,
        start,
        status,
        websocket,
    };
}

describe('outputInitially', () => {
    it('passes each watched entity as an event that keeps its state', async () => {
        const { handler, start, websocket } = setup({});

        start();
        await flush();

        const event = (id: string) => ({
            event_type: 'state_changed',
            entity_id: id,
            event: {
                entity_id: id,
                old_state: websocket.getState(id),
                new_state: websocket.getState(id),
            },
        });
        expect(handler.mock.calls).toEqual([
            [event('light.b')],
            [event('light.a')],
        ]);
    });

    it('waits for the first connection when Home Assistant is not running', async () => {
        const { emitter, handled, start } = setup({ running: false });

        start();
        await flush();
        expect(handled()).toEqual([]);

        emitter.emit(ClientEvent.InitialConnectionReady);
        await flush();
        expect(handled()).toEqual(['light.b', 'light.a']);
    });

    it('finishes one event before the next', async () => {
        const { handled, handler, start } = setup({});
        let finish = () => {};
        handler.mockReturnValueOnce(
            new Promise<void>((resolve) => (finish = resolve)),
        );

        start();
        await flush();
        expect(handled()).toEqual(['light.b']);

        finish();
        await flush();
        expect(handled()).toEqual(['light.b', 'light.a']);
    });

    it('reports a failing event and carries on', async () => {
        const { handled, handler, node, start, status } = setup({});
        const error = new Error('broken');
        handler.mockRejectedValueOnce(error);

        start();
        await flush();

        expect(handled()).toEqual(['light.b', 'light.a']);
        expect(node.error.mock.calls).toEqual([[error]]);
        expect(status.setError).toHaveBeenCalledOnce();
    });

    it('uses the enabled state only once it is loaded', async () => {
        let enabled = false;
        let load = () => {};
        const state = {
            ready: new Promise<void>((resolve) => (load = resolve)),
            isClosed: () => false,
            isEnabled: () => enabled,
        } as unknown as State;
        const { handled, start } = setup({ state });

        start();
        await flush();
        expect(handled()).toEqual([]);

        enabled = true;
        load();
        await flush();
        expect(handled()).toEqual(['light.b', 'light.a']);
    });

    it.each([
        ['is disabled', () => fakeState({ enabled: false })],
        ['has a closed state', () => fakeState({ closed: true })],
        [
            'could not load its state',
            () => fakeState({ ready: Promise.reject(new Error('storage')) }),
        ],
    ])('passes nothing when the node %s', async (_name, createState) => {
        const { handled, node, start } = setup({ state: createState() });

        start();
        await flush();

        expect(handled()).toEqual([]);
        // The state reports its own loading error
        expect(node.error).not.toHaveBeenCalled();
    });

    it('stops when the node closes', async () => {
        const { handled, handler, node, start } = setup({});
        handler.mockImplementationOnce(async () => {
            node.emit('close', false, () => {});
        });

        start();
        await flush();

        expect(handled()).toEqual(['light.b']);
    });
});
