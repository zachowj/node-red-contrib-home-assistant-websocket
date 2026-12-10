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
});
