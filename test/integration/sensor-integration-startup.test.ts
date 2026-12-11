import { describe, expect, it } from 'vitest';

import { NO_VERSION } from '../../src/const';
import {
    createControllerHarness,
    setupControllerTestHarnessGlobals,
} from '../helpers/controllerTestHarness';

setupControllerTestHarnessGlobals();

describe('sensor input while the integration is starting', function () {
    it('waits for the integration to load, then sends the update', async function () {
        const harness = createControllerHarness({
            kind: 'sensor',
            integrationVersion: NO_VERSION,
        });
        let integrationLoaded!: (loaded: boolean) => void;
        harness.websocket.waitForIntegration.mockReturnValueOnce(
            new Promise((resolve) => {
                integrationLoaded = resolve;
            }),
        );

        const input = harness.asyncInput({ payload: '21' });
        await new Promise((resolve) => setImmediate(resolve));
        expect(harness.websocket.send).not.toHaveBeenCalled();

        harness.websocket.integrationVersion = '5.1.0';
        integrationLoaded(true);
        const { done, send } = await input;

        expect(done).toHaveBeenCalledExactlyOnceWith();
        expect(send).toHaveBeenCalledOnce();
        expect(harness.websocket.send).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'nodered/entity', state: '21' }),
        );
    });

    it('fails when the integration does not load in time', async function () {
        const harness = createControllerHarness({
            kind: 'sensor',
            integrationVersion: NO_VERSION,
        });

        const { done, send } = await harness.asyncInput({ payload: '21' });

        expect(done).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ message: 'Integration not loaded' }),
        );
        expect(send).not.toHaveBeenCalled();
        expect(harness.websocket.send).not.toHaveBeenCalled();
    });

    it('sends inputs that waited in the order they arrived', async function () {
        const harness = createControllerHarness({
            kind: 'sensor',
            integrationVersion: NO_VERSION,
            resend: true,
        });
        let integrationLoaded!: () => void;
        const loaded = new Promise<void>((resolve) => {
            integrationLoaded = resolve;
        });
        harness.websocket.waitForIntegration.mockImplementation(async () => {
            await loaded;
            return true;
        });

        // The first input takes longer to process than the second
        const inputs = [
            harness.asyncInput({
                payload: { state: 'first', attributes: { a: 1, b: 2 } },
            }),
            harness.asyncInput({ payload: { state: 'second' } }),
        ];
        await new Promise((resolve) => setImmediate(resolve));
        harness.websocket.integrationVersion = '5.1.0';
        integrationLoaded();
        await Promise.all(inputs);

        const states = harness.websocket.send.mock.calls
            .map(([payload]) => payload as { type: string; state?: string })
            .filter((payload) => payload.type === 'nodered/entity')
            .map((payload) => payload.state);
        expect(states).toEqual(['first', 'second']);
        expect(harness.state.getLastPayload()).toMatchObject({
            state: 'second',
        });
    });

    it('shows a waiting status with the number of queued inputs', async function () {
        const harness = createControllerHarness({
            kind: 'sensor',
            integrationVersion: NO_VERSION,
        });
        let integrationLoaded!: () => void;
        const loaded = new Promise<void>((resolve) => {
            integrationLoaded = resolve;
        });
        harness.websocket.waitForIntegration.mockImplementation(async () => {
            await loaded;
            return true;
        });

        const inputs = [
            harness.asyncInput({ payload: '1' }),
            harness.asyncInput({ payload: '2' }),
        ];
        await new Promise((resolve) => setImmediate(resolve));

        expect(harness.node.status).toHaveBeenLastCalledWith(
            expect.objectContaining({
                fill: 'yellow',
                shape: 'ring',
                text: expect.stringContaining(
                    'waiting for integration (2 queued)',
                ),
            }),
        );

        harness.websocket.integrationVersion = '5.1.0';
        integrationLoaded();
        await Promise.all(inputs);

        expect(harness.node.status).toHaveBeenLastCalledWith(
            expect.objectContaining({ fill: 'green' }),
        );
    });
});
