import { afterEach, describe, expect, it, vi } from 'vitest';

import upgradeNotices from '../../../../src/common/services/UpgradeNotices';
import {
    ClientEvent,
    ClientState,
} from '../../../../src/homeAssistant/Websocket';
import actionNode from '../../../../src/nodes/action';
import { sendInput } from '../../../helpers/controllerTestUtils';
import {
    buildNode,
    closeAllNodes,
    createServer,
    fixtureConfig,
    SERVER_ID,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';

setupNodeHarnessGlobals();

afterEach(async () => {
    await closeAllNodes();
});

describe('action node', function () {
    it.each([
        ['domain and service', { domain: 'light', service: 'turn_off' }],
        ['only domain', { domain: 'light' }],
        ['only service', { service: 'turn_off' }],
        ['action as well', { action: 'light.turn_off', service: 'turn_off' }],
    ])('fails a message with %s in the payload', async function (_, payload) {
        const { websocket } = createServer();
        const node = buildNode(
            actionNode,
            fixtureConfig('action', 'action-default', {
                server: SERVER_ID,
                action: 'switch.toggle',
                blockInputOverrides: false,
            }),
        );

        const { done, send } = await sendInput(node as any, { payload });

        expect(websocket.send).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                message: expect.stringContaining(
                    'Use msg.payload.action instead',
                ),
            }),
        );
    });

    it('says to use payload.action when the node has no action either', async function () {
        createServer();
        const node = buildNode(
            actionNode,
            fixtureConfig('action', 'action-default', {
                server: SERVER_ID,
                action: '',
                blockInputOverrides: false,
            }),
        );

        const { done } = await sendInput(node as any, {
            payload: { domain: 'light', service: 'turn_off' },
        });

        expect(done.mock.calls[0][0].message).toContain(
            'Use msg.payload.action instead',
        );
    });

    it('ignores payload.domain and payload.service with Block Input Overrides on', async function () {
        const { websocket } = createServer();
        const node = buildNode(
            actionNode,
            fixtureConfig('action', 'action-default', {
                server: SERVER_ID,
                action: 'switch.toggle',
                blockInputOverrides: true,
            }),
        );

        const { done } = await sendInput(node as any, {
            payload: { domain: 'light', service: 'turn_off' },
        });

        expect(done).toHaveBeenCalledExactlyOnceWith();
        expect(websocket.send).toHaveBeenCalledWith(
            expect.objectContaining({ domain: 'switch', service: 'toggle' }),
        );
    });

    it.each([
        ['listed', false, { domain: 'light' }, 1],
        ['listed', false, { service: 'turn_off' }, 1],
        ['not listed', true, { domain: 'light' }, 0],
        ['not listed', false, { action: 'light.turn_off' }, 0],
    ])(
        'has its removed inputs %s with Block Input Overrides %s and %o',
        async function (_, blockInputOverrides, payload, calls) {
            const record = vi
                .spyOn(upgradeNotices, 'recordInput')
                .mockResolvedValue();
            createServer();
            const node = buildNode(
                actionNode,
                fixtureConfig('action', 'action-default', {
                    server: SERVER_ID,
                    action: 'switch.toggle',
                    blockInputOverrides,
                }),
            );

            await sendInput(node as any, { payload });

            expect(record.mock.calls).toEqual(
                Array(calls).fill([node, 'input-action-domain-service']),
            );
            record.mockRestore();
        },
    );

    it('accepts a node saved with a domain and service', async function () {
        const { websocket } = createServer();
        const node = buildNode(
            actionNode,
            fixtureConfig('action', 'action-default', {
                server: SERVER_ID,
                version: 8,
                action: 'switch.toggle',
                domain: 'switch',
                service: 'toggle',
                blockInputOverrides: false,
            }),
        );

        await sendInput(node as any, { payload: {} });

        expect(websocket.send).toHaveBeenCalledWith(
            expect.objectContaining({ domain: 'switch', service: 'toggle' }),
        );
    });

    it('keeps the configured action when the message has no domain or service', async function () {
        const { websocket } = createServer();
        const node = buildNode(
            actionNode,
            fixtureConfig('action', 'action-default', {
                server: SERVER_ID,
                action: 'switch.toggle',
                blockInputOverrides: false,
            }),
        );

        await sendInput(node as any, { payload: {} });

        expect(websocket.send).toHaveBeenCalledWith(
            expect.objectContaining({ domain: 'switch', service: 'toggle' }),
        );
    });

    it('sends queued messages once the client is ready again', async function () {
        const { eventBus, websocket } = createServer();
        websocket.connectionState = ClientState.Disconnected;
        const node = buildNode(
            actionNode,
            fixtureConfig('action', 'action-targets', { server: SERVER_ID }),
        );

        await sendInput(node as any, {});
        expect(websocket.send).not.toHaveBeenCalled();

        websocket.connectionState = ClientState.Connected;
        eventBus.emit(ClientEvent.Ready);
        await new Promise((resolve) => setImmediate(resolve));

        expect(websocket.send).toHaveBeenCalledWith(
            expect.objectContaining({
                type: 'call_service',
                domain: 'light',
                service: 'turn_on',
            }),
        );
    });

    it('does not listen for the client being ready without a queue', function () {
        const { eventBus } = createServer();
        buildNode(
            actionNode,
            fixtureConfig('action', 'action-default', { server: SERVER_ID }),
        );

        expect(eventBus.listenerCount(ClientEvent.Ready)).toBe(0);
    });
});
