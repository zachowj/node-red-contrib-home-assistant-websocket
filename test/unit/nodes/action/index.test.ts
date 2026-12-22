import { afterEach, describe, expect, it } from 'vitest';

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
    it('builds the action from payload.domain and payload.service', async function () {
        const { websocket } = createServer();
        const node = buildNode(
            actionNode,
            fixtureConfig('action', 'action-default', {
                server: SERVER_ID,
                action: 'switch.toggle',
                blockInputOverrides: false,
            }),
        );

        await sendInput(node as any, {
            payload: { domain: 'light', service: 'turn_off' },
        });

        expect(websocket.send).toHaveBeenCalledWith(
            expect.objectContaining({
                type: 'call_service',
                domain: 'light',
                service: 'turn_off',
            }),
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
