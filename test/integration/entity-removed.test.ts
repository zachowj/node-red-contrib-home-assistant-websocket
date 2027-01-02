import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import eventsAllNode from '../../src/nodes/events-all';
import eventsStateNode from '../../src/nodes/events-state';
import pollStateNode from '../../src/nodes/poll-state';
import timeNode from '../../src/nodes/time';
import { entity } from '../helpers/controllerTestUtils';
import {
    buildNode,
    closeAllNodes,
    createServer,
    fixtureConfig,
    SERVER_ID,
    setupNodeHarnessGlobals,
} from '../helpers/nodeHarness';
import { watching } from '../helpers/watchedEntitiesHarness';

setupNodeHarnessGlobals();

const ENTITY_ID = 'sensor.kitchen_temperature';
const DATE = '2099-01-01T00:00:00Z';

function setup(
    constructor: (this: any, config: any) => void,
    file: string,
    overrides: Record<string, any>,
) {
    const { websocket } = createServer({
        [ENTITY_ID]: entity(ENTITY_ID, DATE),
    });
    const node = buildNode(
        constructor,
        fixtureConfig(file, `${file}-default`, {
            server: SERVER_ID,
            ...overrides,
        }),
    );
    const change = async (state: string | null) => {
        websocket.onClientEvents({
            event_type: 'state_changed',
            data: {
                entity_id: ENTITY_ID,
                old_state: entity(ENTITY_ID, DATE),
                new_state: state === null ? null : entity(ENTITY_ID, state),
            },
        } as never);
        await vi.advanceTimersByTimeAsync(0);
    };

    return { node, change };
}

describe('a removed entity', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(async () => {
        await closeAllNodes();
        vi.useRealTimers();
    });

    it('is output by events: all', async () => {
        const { node, change } = setup(eventsAllNode, 'events-all', {
            eventType: 'state_changed',
            waitForRunning: false,
            outputProperties: [],
        });

        await change(null);

        await vi.waitFor(() => expect(node.send).toHaveBeenCalledOnce());
    });

    const eventsState = (overrides: Record<string, any> = {}) =>
        setup(eventsStateNode, 'events-state', {
            ...watching({ entity: [ENTITY_ID] }),
            outputInitially: false,
            ...overrides,
        });

    it('sends nothing from events: state', async () => {
        const { node, change } = eventsState();

        await change(null);

        expect(node.send).not.toHaveBeenCalled();
        expect(node.error).not.toHaveBeenCalled();
    });

    it("cancels the events: state node's For", async () => {
        const { node, change } = eventsState({
            for: '5',
            forType: 'num',
            forUnits: 'seconds',
            conditions: { condition: 'and', conditions: [] },
        });

        await change('warm');
        expect(vi.getTimerCount()).toBe(1);

        await change(null);
        expect(vi.getTimerCount()).toBe(0);
        await vi.advanceTimersByTimeAsync(10_000);

        expect(node.send).not.toHaveBeenCalled();
    });

    it('keeps the For of another entity running', async () => {
        const otherId = 'sensor.hall_temperature';
        const { eventBus } = createServer({});
        const node = buildNode(
            eventsStateNode,
            fixtureConfig('events-state', 'events-state-default', {
                server: SERVER_ID,
                ...watching({ entity: [ENTITY_ID, otherId] }),
                outputInitially: false,
                for: '5',
                forType: 'num',
                forUnits: 'seconds',
                conditions: { condition: 'and', conditions: [] },
            }),
        );
        const emit = async (id: string, state: string | null) => {
            eventBus.emit(`ha_events:state_changed:${id}`, {
                entity_id: id,
                event: {
                    entity_id: id,
                    old_state: entity(id, 'before'),
                    new_state: state === null ? null : entity(id, state),
                },
            });
            await vi.advanceTimersByTimeAsync(0);
        };

        await emit(ENTITY_ID, 'warm');
        await emit(otherId, 'warm');
        await emit(ENTITY_ID, null);
        await vi.advanceTimersByTimeAsync(5_000);

        expect(node.send).toHaveBeenCalledOnce();
    });

    it('sends nothing from poll state', async () => {
        const { node, change } = setup(pollStateNode, 'poll-state', {
            entityId: ENTITY_ID,
            outputInitially: false,
            outputOnChanged: true,
        });
        await vi.advanceTimersByTimeAsync(0);
        node.send.mockClear();

        await change(null);

        expect(node.send).not.toHaveBeenCalled();
        expect(node.error).not.toHaveBeenCalled();
    });

    it("reschedules the time node when its offset's entity changes, not when it is removed", async () => {
        const offsetId = 'input_number.offset';
        const { eventBus } = createServer({
            [ENTITY_ID]: entity(ENTITY_ID, DATE),
        });
        const node = buildNode(
            timeNode,
            fixtureConfig('time', 'time-default', {
                server: SERVER_ID,
                entityId: ENTITY_ID,
                offset: `$entities("${offsetId}").state`,
                offsetType: 'jsonata',
            }),
        );
        await vi.advanceTimersByTimeAsync(0);
        node.status.mockClear();

        eventBus.emit(`ha_events:state_changed:${offsetId}`, {
            event: { new_state: null },
        });
        await vi.advanceTimersByTimeAsync(0);

        expect(node.status).not.toHaveBeenCalled();

        eventBus.emit(`ha_events:state_changed:${offsetId}`, {
            event: { new_state: entity(offsetId, '1') },
        });
        await vi.waitFor(() => expect(node.status).toHaveBeenCalled());
    });

    it("cancels the time node's schedule until the entity returns", async () => {
        const { node, change } = setup(timeNode, 'time', {
            entityId: ENTITY_ID,
        });
        await vi.advanceTimersByTimeAsync(0);
        expect(vi.getTimerCount()).toBeGreaterThan(0);

        await change(null);

        expect(vi.getTimerCount()).toBe(0);
        expect(node.status).toHaveBeenLastCalledWith(
            expect.objectContaining({ fill: 'red' }),
        );
        expect(node.error).not.toHaveBeenCalled();

        await change(DATE);

        expect(node.status).toHaveBeenLastCalledWith(
            expect.objectContaining({
                text: expect.stringContaining('Next at'),
            }),
        );
    });
});
