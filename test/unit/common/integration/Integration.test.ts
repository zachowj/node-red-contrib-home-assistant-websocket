import { EventEmitter } from 'events';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import HomeAssistantError from '../../../../src/common/errors/HomeAssistantError';
import {
    IntegrationState,
    MessageType,
} from '../../../../src/common/integration/Integration';
import Status from '../../../../src/common/status/Status';
import { NO_VERSION } from '../../../../src/const';
import { RED } from '../../../../src/globals';
import { BaseNode, ServerNodeConfig } from '../../../../src/types/nodes';
import {
    createRegistering,
    createSetup,
    flush,
    Kind,
    kinds,
    setupGlobals,
} from '../../../helpers/integrationHarness';

// A real status, with the node that shows it
function createNodeStatus() {
    const node = Object.assign(new EventEmitter(), {
        status: vi.fn(),
    }) as unknown as BaseNode;
    const status = new Status({ config: {} as ServerNodeConfig, node });

    return {
        status,
        shown: vi.mocked(node.status),
        close: () => node.emit('close'),
    };
}

const shownAs = (key: string) =>
    expect.objectContaining({ text: expect.stringContaining(key) });

// Only a subscribing kind has a subscription to end
function expectUnsubscribed(kind: Kind, unsubscribe: ReturnType<typeof vi.fn>) {
    expect(unsubscribe).toHaveBeenCalledTimes(kind.subscribes ? 1 : 0);
}

describe.each(kinds)('registering: $name', function (kind) {
    beforeAll(setupGlobals);

    it('registers again after a reload', async function () {
        const setup = await createRegistering(kind);
        await setup.reply(0);

        await setup.unload();
        await setup.load();
        await setup.reply(1);

        expect(setup.replies).toHaveLength(2);
        expect(setup.integration.isRegistered).toBe(true);
    });

    it('ends with one registration after reloads while registering', async function () {
        const setup = await createRegistering(kind);

        for (let i = 0; i < 3; i++) {
            await setup.unload();
            await setup.load();
        }
        expect(setup.replies).toHaveLength(1);

        const first = await setup.reply(0);
        expectUnsubscribed(kind, first);
        expect(setup.replies).toHaveLength(2);
        expect(setup.integration.isRegistered).toBe(false);

        const second = await setup.reply(1);
        expect(setup.replies).toHaveLength(2);
        expect(setup.integration.isRegistered).toBe(true);
        expect(second).not.toHaveBeenCalled();
    });

    it('registers again without an error when the outdated registration fails', async function () {
        const setup = await createRegistering(kind);
        await setup.unload();
        await setup.load();

        setup.replies[0].reject({ code: 'unknown', message: 'Not loaded' });
        await flush();
        await setup.reply(1);

        expect(setup.integration.isRegistered).toBe(true);
        expect(setup.error).not.toHaveBeenCalled();
        expect(setup.status.setRegistrationFailed).not.toHaveBeenCalled();
    });

    it('waits for the next load when unloaded while registering', async function () {
        const setup = await createRegistering(kind);
        await setup.unload();

        const first = await setup.reply(0);

        expectUnsubscribed(kind, first);
        expect(setup.replies).toHaveLength(1);
        expect(setup.integration.isRegistered).toBe(false);
        expect(setup.status.setSuccess).not.toHaveBeenCalled();

        await setup.load();
        await setup.reply(1);

        expect(setup.integration.isRegistered).toBe(true);
    });

    it('stays unregistered when closed while registering', async function () {
        const setup = await createRegistering(kind);

        const done = await setup.close();
        const unsubscribe = await setup.reply(0);

        expect(done).toHaveBeenCalledWith();
        expectUnsubscribed(kind, unsubscribe);
        expect(setup.replies).toHaveLength(1);
        expect(setup.integration.isRegistered).toBe(false);
        expect(setup.homeAssistant.entityRefCount).toBe(0);
        expect(setup.status.setSuccess).not.toHaveBeenCalled();
    });

    it('says nothing about a failure that arrives after close', async function () {
        const setup = await createRegistering(kind);
        await setup.close();

        setup.replies[0].reject({ code: 'unknown', message: 'Nope' });
        await flush();

        expect(setup.error).not.toHaveBeenCalled();
        expect(setup.status.setRegistrationFailed).not.toHaveBeenCalled();
    });

    it('reports a failed registration and can register later', async function () {
        const setup = await createRegistering(kind);

        setup.replies[0].reject(new Error('Nope'));
        await flush();

        expect(setup.error).toHaveBeenCalledWith(
            'home-assistant.error.registering_entity',
        );
        expect(RED._).toHaveBeenCalledWith(
            'home-assistant.error.registering_entity',
            { error: kind.Integration ? 'Nope' : '"Nope"' },
        );
        expect(setup.status.setRegistrationFailed).toHaveBeenCalledWith(
            'home-assistant.status.error_registering',
        );

        await setup.load();
        await setup.reply(1);

        expect(setup.integration.isRegistered).toBe(true);
    });
});

describe.each(kinds)('statuses: $name', function (kind) {
    beforeAll(setupGlobals);

    it('drops a status when its node closes', async function () {
        const setup = await createRegistering(kind);
        const closing = createNodeStatus();
        const staying = createNodeStatus();
        setup.integration.setStatus(closing.status);
        setup.integration.setStatus(staying.status);

        closing.close();
        await setup.reply(0);

        expect(closing.shown).not.toHaveBeenCalled();
        expect(staying.shown).toHaveBeenCalledWith(
            shownAs('home-assistant.status.registered'),
        );
    });

    it('shows a status added after success as registered', async function () {
        const setup = await createRegistering(kind);
        await setup.reply(0);
        const late = createNodeStatus();

        setup.integration.setStatus(late.status);

        expect(late.shown).toHaveBeenCalledExactlyOnceWith(
            shownAs('home-assistant.status.registered'),
        );
    });

    it('shows a status added after a failed registration that failure', async function () {
        const setup = await createRegistering(kind);
        setup.replies[0].reject(new Error('Nope'));
        await flush();
        const late = createNodeStatus();

        setup.integration.setStatus(late.status);

        expect(late.shown).toHaveBeenCalledExactlyOnceWith(
            shownAs('home-assistant.status.error_registering'),
        );
    });

    it('shows a status added after "not installed" that error', async function () {
        const setup = await createRegistering(kind);
        await setup.reply(0);
        await setup.unload();
        setup.websocket.integrationVersion = NO_VERSION;
        setup.emit(IntegrationState.Loaded);
        await flush();
        const late = createNodeStatus();

        setup.integration.setStatus(late.status);

        expect(late.shown).toHaveBeenCalledExactlyOnceWith(
            shownAs('home-assistant.status.error'),
        );
    });

    it('replays nothing before the first outcome', async function () {
        const setup = await createRegistering(kind);
        const late = createNodeStatus();

        setup.integration.setStatus(late.status);

        expect(late.shown).not.toHaveBeenCalled();
    });

    it.each(['unload', 'disconnect', 'close'] as const)(
        'replays nothing after %s',
        async function (event) {
            const setup = await createRegistering(kind);
            await setup.reply(0);
            await setup[event]();
            const late = createNodeStatus();

            setup.integration.setStatus(late.status);

            expect(late.shown).not.toHaveBeenCalled();
        },
    );
});

describe.each(kinds)('sendUpdateConfig: $name', function (kind) {
    beforeAll(setupGlobals);

    it('wraps a Home Assistant API error in a HomeAssistantError', async function () {
        const setup = createSetup(kind);
        setup.websocket.send.mockRejectedValueOnce({
            code: 'unknown',
            message: 'Nope',
        });

        await expect(
            setup.integration.sendUpdateConfig('server_1', 'node_id', {
                key: 'value',
            }),
        ).rejects.toBeInstanceOf(HomeAssistantError);
    });

    it('rethrows an error that is not a Home Assistant API error', async function () {
        const setup = createSetup(kind);
        const error = new Error('Nope');
        setup.websocket.send.mockRejectedValueOnce(error);

        await expect(
            setup.integration.sendUpdateConfig('server_1', 'node_id', {}),
        ).rejects.toBe(error);
    });
});

const entityKinds = kinds.filter((kind) => kind.Integration);
const removeMessage = expect.objectContaining({
    type: MessageType.Discovery,
    node_id: 'node_id',
    remove: true,
});

describe.each(entityKinds)(
    'removing while registering: $name',
    function (kind) {
        beforeAll(setupGlobals);

        it('sends the remove message without waiting for the reply', async function () {
            const setup = await createRegistering(kind);

            const done = await setup.close(true);

            expect(setup.websocket.send).toHaveBeenCalledWith(removeMessage);
            expect(done).toHaveBeenCalledWith();

            const unsubscribe = await setup.reply(0);
            expectUnsubscribed(kind, unsubscribe);
            expect(setup.homeAssistant.entityRefCount).toBe(0);
        });

        it('sends the device removal when the device config is deleted', async function () {
            const setup = await createRegistering(kind);

            const done = await setup.closeDevice(true);

            expect(setup.websocket.send).toHaveBeenCalledWith({
                type: MessageType.RemoveDevice,
                node_id: 'device_config_node',
            });
            expect(done).toHaveBeenCalledWith();
        });

        it('keeps the entity when the node closes without being deleted', async function () {
            const setup = await createRegistering(kind);

            await setup.close();
            await setup.closeDevice(false);

            expect(setup.websocket.send).not.toHaveBeenCalledWith(
                removeMessage,
            );
            expect(setup.websocket.send).not.toHaveBeenCalledWith(
                expect.objectContaining({ type: MessageType.RemoveDevice }),
            );
        });

        it('keeps the subscription when a registered node closes without being deleted', async function () {
            const setup = await createRegistering(kind);
            const unsubscribe = await setup.reply(0);

            await setup.close();

            expect(unsubscribe).not.toHaveBeenCalled();
            expect(setup.websocket.send).not.toHaveBeenCalledWith(
                removeMessage,
            );
            expect(setup.homeAssistant.entityRefCount).toBe(0);
        });

        it('does not retry without the stored state after close', async function () {
            const setup = createSetup(kind);
            setup.state.getLastPayload.mockReturnValue({ state: 'abc' });
            setup.state.isEnabled.mockReturnValue(true);
            setup.integration.init();
            await flush();
            await setup.close(true);

            setup.replies[0].reject({
                code: 'invalid_format',
                message: 'Nope',
            });
            await flush();

            expect(setup.replies).toHaveLength(1);
            expect(setup.warn).not.toHaveBeenCalled();
            expect(setup.state.setLastPayload).not.toHaveBeenCalled();
            expect(setup.error).not.toHaveBeenCalled();
        });

        it('does not retry when closed while the stored state is dropped', async function () {
            const setup = createSetup(kind);
            setup.state.getLastPayload.mockReturnValue({ state: 'abc' });
            setup.state.isEnabled.mockReturnValue(true);
            const stored = Promise.withResolvers<void>();
            setup.state.setLastPayload.mockReturnValue(stored.promise);
            setup.integration.init();
            await flush();

            setup.replies[0].reject({
                code: 'invalid_format',
                message: 'Nope',
            });
            await flush();
            await setup.close(true);
            stored.resolve();
            await flush();

            expect(setup.replies).toHaveLength(1);
            expect(setup.error).not.toHaveBeenCalled();
        });
    },
);
