import { describe, expect, it } from 'vitest';

import { NO_VERSION } from '../../src/const';
import {
    createControllerHarness,
    setupControllerTestHarnessGlobals,
} from '../helpers/controllerTestHarness';

setupControllerTestHarnessGlobals();

describe('sensor input while the integration is starting', function () {
    it('saves the update at once, without waiting to send it', async function () {
        const harness = createControllerHarness({
            kind: 'sensor',
            integrationVersion: NO_VERSION,
        });

        const { done, send } = await harness.asyncInput({ payload: '21' });

        expect(done).toHaveBeenCalledExactlyOnceWith();
        expect(send).toHaveBeenCalledOnce();
        expect(harness.websocket.waitForIntegration).not.toHaveBeenCalled();
        expect(harness.websocket.send).not.toHaveBeenCalled();
        expect(harness.state.getLastPayload()).toMatchObject({ state: '21' });
        expect(harness.node.status).toHaveBeenLastCalledWith(
            expect.objectContaining({
                text: expect.stringContaining('saved, not sent'),
            }),
        );
    });
});
