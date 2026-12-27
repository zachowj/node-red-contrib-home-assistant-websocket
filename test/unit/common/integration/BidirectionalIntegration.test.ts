import { beforeAll, describe, expect, it, vi } from 'vitest';

import { RED } from '../../../../src/globals';
import {
    createRegistering,
    flush,
    setupGlobals,
} from '../../../helpers/integrationHarness';

describe('BidirectionalIntegration', function () {
    beforeAll(setupGlobals);

    it('registers once and unsubscribes when the node closes', async function () {
        const setup = await createRegistering();

        const unsubscribe = await setup.reply(0);
        await setup.load();

        expect(setup.replies).toHaveLength(1);
        expect(setup.integration.isRegistered).toBe(true);

        await setup.close();

        expect(unsubscribe).toHaveBeenCalledOnce();
    });

    it('calls done once with no argument when unregistering succeeds', async function () {
        const setup = await createRegistering();
        const unsubscribe = await setup.reply(0);
        await setup.load();
        const done = vi.fn();

        await setup.integration.closeNode(false, done);

        expect(done).toHaveBeenCalledExactlyOnceWith();
        expect(unsubscribe).toHaveBeenCalledOnce();
    });

    it('calls done once with the error when unregistering fails', async function () {
        const setup = await createRegistering();
        const unsubscribe = await setup.reply(0);
        await setup.load();
        const error = new Error('unregister failed');
        unsubscribe.mockRejectedValue(error);
        const done = vi.fn();

        await setup.integration.closeNode(false, done);

        expect(done).toHaveBeenCalledExactlyOnceWith(error);
    });

    it('calls done once without unregistering when the integration is not loaded', async function () {
        const setup = await createRegistering();
        const unsubscribe = await setup.reply(0);
        await setup.unload();
        const done = vi.fn();

        await setup.integration.closeNode(false, done);

        expect(done).toHaveBeenCalledExactlyOnceWith();
        expect(unsubscribe).not.toHaveBeenCalled();
    });

    it('registers again when ending the outdated subscription fails', async function () {
        const setup = await createRegistering();
        await setup.unload();
        await setup.load();

        setup.replies[0].resolve(
            vi.fn().mockRejectedValue({
                code: 'not_found',
                message: 'Not found',
            }),
        );
        await flush();
        await setup.reply(1);

        expect(setup.integration.isRegistered).toBe(true);
        expect(setup.error).not.toHaveBeenCalled();
    });

    it('logs a rejection that is not an error object', async function () {
        const setup = await createRegistering();

        setup.replies[0].reject(3);
        await flush();

        expect(setup.error).toHaveBeenCalledWith(
            'home-assistant.error.registering_entity',
        );
        expect(RED._).toHaveBeenCalledWith(
            'home-assistant.error.registering_entity',
            { error: '3' },
        );
    });
});
