import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import storageService from '../../../../src/common/services/StorageService';
import { homeAssistantConnections } from '../../../../src/homeAssistant';
import { ClientEvent } from '../../../../src/homeAssistant/Websocket';
import switchNode from '../../../../src/nodes/switch';
import { entity } from '../../../helpers/controllerTestUtils';
import {
    buildExposedNode,
    exposedNodeKind,
    shownStatus,
} from '../../../helpers/exposedNodes';
import {
    buildNode,
    closeAllNodes,
    fixtureConfig,
    SERVER_ID,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';
import { flush } from '../../../helpers/watchedEntitiesHarness';

setupNodeHarnessGlobals();

const HALL = 'light.hall';
const KITCHEN = 'light.kitchen';

async function build(
    config: Record<string, any> = {},
    options?: Parameters<typeof buildExposedNode>[2],
) {
    const built = await buildExposedNode(
        exposedNodeKind('events: state'),
        {
            entities: { entity: [HALL, KITCHEN], substring: [], regex: [] },
            for: '4',
            forUnits: 'seconds',
            ...config,
        },
        options,
    );

    // Sends a state change the way Home Assistant does, without waiting for
    // the node to handle it
    const receive = (to: string, entityId = HALL, from = 'off') =>
        built.websocket.onClientEvents({
            event_type: 'state_changed',
            data: {
                entity_id: entityId,
                old_state: entity(entityId, from),
                new_state: entity(entityId, to),
            },
        } as never);

    return {
        ...built,
        receive,
        change: async (...args: Parameters<typeof receive>) => {
            receive(...args);
            await flush();
        },
        wait: async (seconds: number) => {
            await vi.advanceTimersByTimeAsync(seconds * 1000);
            await flush();
        },
    };
}

// Passes for `on`, so the node has both outputs
const conditions = {
    condition: 'and',
    conditions: [
        {
            condition: 'trigger_entity',
            state: 'new',
            property: 'state',
            operator: 'is',
            values: [{ value: 'on', valueType: 'str' }],
        },
    ],
};

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(async () => {
    await closeAllNodes();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('events-state For timers and the node switch', () => {
    describe.each([
        ['with conditions', { conditions }],
        ['without conditions', {}],
        ['with Use pre-1.0 For', { conditions, pre1For: true }],
    ])('%s', (_name, config) => {
        it('sends nothing when switched off before the timers end', async () => {
            const { change, node, turnSwitch, wait } = await build(config);

            await change('on', HALL);
            await change('on', KITCHEN);
            await turnSwitch(false);
            await wait(10);

            expect(node.send).not.toHaveBeenCalled();
        });

        it('sends nothing when switched off and on before the timer ends', async () => {
            const { change, node, turnSwitch, wait } = await build(config);

            await change('on');
            await wait(1);
            await turnSwitch(false);
            await turnSwitch(true);
            await wait(10);

            expect(node.send).not.toHaveBeenCalled();
        });

        it('sends an already sent entity again, a full For after its next change', async () => {
            const { change, node, turnSwitch, wait } = await build(config);
            await change('on');
            await wait(4);
            expect(node.send).toHaveBeenCalledTimes(1);

            await turnSwitch(false);
            await turnSwitch(true);
            await wait(10);
            expect(node.send).toHaveBeenCalledTimes(1);

            // The pre-1.0 For and a For without conditions need a new state
            await change('on');
            await wait(3);
            expect(node.send).toHaveBeenCalledTimes(1);
            await wait(1);
            expect(node.send).toHaveBeenCalledTimes(2);
        });
    });

    it('starts again from a change of attributes only', async () => {
        const { change, node, turnSwitch, wait } = await build({
            conditions,
            outputOnlyOnStateChange: false,
        });
        await change('on');
        await wait(4);

        await turnSwitch(false);
        await turnSwitch(true);
        await change('on', HALL, 'on');
        await wait(4);

        expect(node.send).toHaveBeenCalledTimes(2);
    });

    it('keeps its timers when Home Assistant repeats that the switch is on', async () => {
        const { change, node, turnSwitch, wait } = await build();

        await change('on');
        await turnSwitch(true);
        await wait(4);

        expect(node.send).toHaveBeenCalledTimes(1);
    });

    describe.each([
        ['switched off', [false]],
        ['switched off and on', [false, true]],
    ])('%s while something is in progress', (_name, switches) => {
        const toggle = (turnSwitch: (state: boolean) => Promise<void>) =>
            Promise.all(switches.map((state) => turnSwitch(state)));

        it.each([
            ['passes', 'on'],
            ['fails', 'idle'],
        ])(
            'drops a state change that %s, and starts no timer',
            async (_result, state) => {
                const { node, receive, turnSwitch, wait } = await build({
                    conditions,
                });

                receive(state);
                await toggle(turnSwitch);
                await wait(10);

                expect(node.send).not.toHaveBeenCalled();
            },
        );

        it('drops a state change that is sent without a For', async () => {
            const { node, receive, turnSwitch } = await build({ for: '0' });

            receive('on');
            await toggle(turnSwitch);

            expect(node.send).not.toHaveBeenCalled();
        });

        it('drops a timer end', async () => {
            const { change, node, turnSwitch } = await build({ conditions });
            await change('on');

            vi.advanceTimersByTime(4000);
            await toggle(turnSwitch);

            expect(node.send).not.toHaveBeenCalled();
        });
    });

    it('sends nothing when switched off while the message is being built', async () => {
        const { change, node, turnSwitch } = await build({
            for: '0',
            outputProperties: [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: 'key',
                    valueType: 'flow',
                },
            ],
        });
        let off: Promise<void> | undefined;
        node.context().flow.get.mockImplementation(() => {
            off = turnSwitch(false);
        });

        await change('on');
        await off;

        expect(off).toBeDefined();
        expect(node.send).not.toHaveBeenCalled();
    });

    // A switch node shares the entity config, and saves before it's done
    describe('switched by a switch node', () => {
        async function buildWithSwitchNode() {
            const built = await build({ conditions });
            const switchControl = buildNode(
                switchNode,
                fixtureConfig('switch', 'switch-default', {
                    server: SERVER_ID,
                    entityConfig: built.switchNode.id,
                }),
            );
            await flush();
            let finishSaves = () => {};
            const saving = new Promise<void>((resolve) => {
                finishSaves = resolve;
            });
            vi.spyOn(storageService, 'saveNodeData').mockReturnValue(saving);

            return {
                ...built,
                finishSaves: async () => {
                    finishSaves();
                    await flush();
                },
                enable: async (enable: boolean) => {
                    switchControl.emit('input', { enable }, vi.fn(), vi.fn());
                    await flush();
                },
            };
        }

        it('sends nothing when the timer ends while the switch is being saved', async () => {
            const { change, enable, finishSaves, node, wait } =
                await buildWithSwitchNode();
            await change('on');

            await enable(false);
            await wait(10);
            await finishSaves();

            expect(node.send).not.toHaveBeenCalled();
        });

        it('cancels the timer when switched off and on before the save is done', async () => {
            const { change, enable, finishSaves, node, wait } =
                await buildWithSwitchNode();
            await change('on');

            await enable(false);
            await enable(true);
            await finishSaves();
            await wait(10);

            expect(node.send).not.toHaveBeenCalled();
        });
    });

    // The condition compares with flow context, which the test can change
    describe('when the timer would end on conditions fail', () => {
        const fromContext = {
            condition: 'and',
            conditions: [
                {
                    ...conditions.conditions[0],
                    values: [{ value: 'key', valueType: 'flow' }],
                },
            ],
        };

        async function startTimer() {
            const built = await build({ conditions: fromContext });
            const get = built.node.context().flow.get;
            get.mockReturnValue('on');
            await built.change('on');
            return { ...built, get };
        }

        it('sends on conditions fail while the switch stays on', async () => {
            const { get, node, wait } = await startTimer();
            get.mockReturnValue('other');

            await wait(4);

            expect(node.send).toHaveBeenCalledExactlyOnceWith([
                null,
                expect.anything(),
            ]);
        });

        it('sends nothing on either output when switched off', async () => {
            const { get, node, turnSwitch, wait } = await startTimer();
            get.mockReturnValue('other');

            await turnSwitch(false);
            await wait(10);

            expect(node.send).not.toHaveBeenCalled();
        });

        it.each([
            ['passes', 'on'],
            ['fails', 'other'],
        ])(
            'sends nothing when switched off while the conditions are evaluated, and the result %s',
            async (_result, value) => {
                const { get, node, turnSwitch, wait } = await startTimer();
                let off: Promise<void> | undefined;
                get.mockImplementation(() => {
                    off = turnSwitch(false);
                    return value;
                });

                await wait(4);
                await off;

                expect(off).toBeDefined();
                expect(node.send).not.toHaveBeenCalled();
            },
        );
    });

    it('sends no other current state when switched off and on during Output initially', async () => {
        const built = await build(
            {
                for: '0',
                outputInitially: true,
                outputProperties: [
                    {
                        property: 'payload',
                        propertyType: 'msg',
                        value: 'key',
                        valueType: 'flow',
                    },
                ],
            },
            {
                beforeNode: async () => {
                    homeAssistantConnections.get(
                        SERVER_ID,
                    )!.websocket.isHomeAssistantRunning = false;
                },
            },
        );
        const { emit, node, turnSwitch, websocket } = built;
        let toggled: Promise<unknown> | undefined;
        node.context().flow.get.mockImplementation(() => {
            toggled ??= Promise.all([turnSwitch(false), turnSwitch(true)]);
        });
        websocket.states = {
            [HALL]: entity(HALL, 'on'),
            [KITCHEN]: entity(KITCHEN, 'on'),
        } as never;
        websocket.isHomeAssistantRunning = true;

        await emit(ClientEvent.InitialConnectionReady);
        await toggled;
        await flush();

        expect(toggled).toBeDefined();
        expect(node.send).not.toHaveBeenCalled();
    });

    describe('status after switching on', () => {
        const running = {
            fill: 'green',
            shape: 'ring',
            text: 'home-assistant.status.running',
        };

        it('shows the connection instead of a cancelled wait', async () => {
            const { change, node, turnSwitch } = await build();
            await change('on');
            expect(shownStatus(node)).not.toEqual(running);

            await turnSwitch(false);
            await turnSwitch(true);

            expect(shownStatus(node)).toEqual(running);
        });

        it('shows a standing problem instead of a cancelled wait', async () => {
            const { change, node, turnSwitch } = await build({
                entities: { entity: [HALL], substring: [], regex: ['['] },
            });
            await change('on');

            await turnSwitch(false);
            await turnSwitch(true);

            expect(shownStatus(node)).toMatchObject({
                fill: 'red',
                shape: 'ring',
            });
        });

        it('shows the connection when the timer end was being sent', async () => {
            const { change, node, turnSwitch, wait } = await build({
                outputProperties: [
                    {
                        property: 'payload',
                        propertyType: 'msg',
                        value: 'key',
                        valueType: 'flow',
                    },
                ],
            });
            let off: Promise<void> | undefined;
            node.context().flow.get.mockImplementation(() => {
                off = turnSwitch(false);
            });
            await change('on');

            await wait(4);
            await off;
            await turnSwitch(true);

            expect(node.send).not.toHaveBeenCalled();
            expect(shownStatus(node)).toEqual(running);
        });

        it('is as before without a waiting timer', async () => {
            const { change, node, turnSwitch, wait } = await build();
            await change('on');
            await wait(4);
            const before = shownStatus(node);

            await turnSwitch(false);
            await turnSwitch(true);

            expect(shownStatus(node)).toEqual(before);
        });
    });
});
