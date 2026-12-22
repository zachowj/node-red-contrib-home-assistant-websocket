import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';

import ClientEvents from '../../../../src/common/events/ClientEvents';
import { SUPERVISOR_URL } from '../../../../src/homeAssistant';
import { ClientEvent } from '../../../../src/homeAssistant/Websocket';
import ConnectionLog from '../../../../src/nodes/config-server/ConnectionLog';
import { RuntimeNode } from '../../../helpers/nodeHarness';

const HOST = 'http://homeassistant.local:8123';

function setup(addon = false) {
    const node = new RuntimeNode();
    node.config = { addon };
    node.credentials = { host: HOST };
    const emitter = new EventEmitter();
    // eslint-disable-next-line no-new
    new ConnectionLog(
        node as any,
        new ClientEvents({ node: node as any, emitter }),
    );
    return { emitter, node };
}

describe('ConnectionLog', function () {
    it.each([
        [ClientEvent.Connecting, `Connecting to ${HOST}`],
        [ClientEvent.Open, `Connected to ${HOST}`],
        [ClientEvent.Close, `Connection closed to ${HOST}`],
    ])('logs %s', function (event, message) {
        const { emitter, node } = setup();

        emitter.emit(event);

        expect(node.log).toHaveBeenCalledExactlyOnceWith(message);
    });

    it.each([
        [ClientEvent.Running, [], 'HA State: running'],
        [ClientEvent.StatesLoaded, [], 'States Loaded'],
        [ClientEvent.ServicesLoaded, [], 'Services Loaded'],
        [ClientEvent.RegistriesLoaded, [], 'Registries Loaded'],
        ['integration', ['loaded'], 'Integration: loaded'],
    ])('debug logs %s', function (event, args, message) {
        const { emitter, node } = setup();

        emitter.emit(event, ...args);

        expect(node.debug).toHaveBeenCalledExactlyOnceWith(message);
    });

    it('debug logs errors', function () {
        const { emitter, node } = setup();
        const error = new Error('boom');

        emitter.emit(ClientEvent.Error, error);

        expect(node.debug).toHaveBeenCalledWith(error);
    });

    it('names the Supervisor for an add-on server', function () {
        const { emitter, node } = setup(true);

        emitter.emit(ClientEvent.Open);

        expect(node.log).toHaveBeenCalledWith(`Connected to ${SUPERVISOR_URL}`);
    });

    it('logs closing the connection when the node closes', function () {
        const { node } = setup();
        const done = vi.fn();

        node.emit('close', false, done);

        expect(node.log).toHaveBeenCalledWith(`Closing connection to ${HOST}`);
        expect(done).toHaveBeenCalled();
    });
});
