import { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeepMockProxy, mockDeep } from 'vitest-mock-extended';

import { NodeType, PRINT_TO_DEBUG_TOPIC } from '../../../src/const';
import { setRED } from '../../../src/globals';
import {
    debugToClient,
    getConfigNodes,
    getExposeAsConfigNode,
    getServerConfigNode,
} from '../../../src/helpers/node';
import { translateKey } from '../../helpers/translate';

describe('node helpers', function () {
    let red: DeepMockProxy<NodeAPI>;
    let nodes: Record<string, any>;

    beforeEach(function () {
        nodes = {};
        red = mockDeep<NodeAPI>();
        red.nodes.getNode.mockImplementation((id: string) => nodes[id]);
        red._.mockImplementation(translateKey);
        setRED(red);
    });

    const credentialedServer = (extra: object = {}) => ({
        id: 'server',
        config: {},
        credentials: { host: 'http://ha', access_token: 'token' },
        ...extra,
    });

    describe('getServerConfigNode', function () {
        it('throws without an id', function () {
            expect(() => getServerConfigNode()).toThrow(
                'Invalid server config',
            );
        });

        it('throws when the node is not found', function () {
            expect(() => getServerConfigNode('missing')).toThrow(
                'Invalid server config',
            );
        });

        it('throws when credentials are missing', function () {
            nodes.server = credentialedServer({ credentials: {} });
            expect(() => getServerConfigNode('server')).toThrow(
                'Invalid server config',
            );
        });

        it('returns a server with credentials', function () {
            nodes.server = credentialedServer();
            expect(getServerConfigNode('server')).toBe(nodes.server);
        });

        it('accepts an add-on server without credentials', function () {
            nodes.server = credentialedServer({
                config: { addon: true },
                credentials: {},
            });
            expect(getServerConfigNode('server')).toBe(nodes.server);
        });
    });

    describe('getConfigNodes', function () {
        const redStatus = {
            shape: 'dot',
            fill: 'red',
            text: 'error',
        };

        it('sets error status and throws when the entity config is missing', function () {
            const node: any = {
                config: { entityConfig: 'missing' },
                status: vi.fn(),
            };
            expect(() => getConfigNodes(node)).toThrow('Invalid entity config');
            expect(node.status).toHaveBeenCalledWith(redStatus);
        });

        it('throws when the server config node is missing', function () {
            nodes.entity = { config: { server: 'missing' } };
            const node: any = {
                config: { entityConfig: 'entity' },
                status: vi.fn(),
            };
            expect(() => getConfigNodes(node)).toThrow('Invalid server config');
        });

        it('returns both config nodes', function () {
            nodes.entity = { config: { server: 'server' } };
            nodes.server = credentialedServer();
            const node: any = {
                config: { entityConfig: 'entity' },
                status: vi.fn(),
            };
            expect(getConfigNodes(node)).toEqual({
                entityConfigNode: nodes.entity,
                serverConfigNode: nodes.server,
            });
            expect(node.status).not.toHaveBeenCalled();
        });
    });

    describe('getExposeAsConfigNode', function () {
        it('returns the node for an id', function () {
            nodes.expose = { id: 'expose' };
            expect(getExposeAsConfigNode('expose')).toBe(nodes.expose);
        });

        it('returns undefined without an id', function () {
            expect(getExposeAsConfigNode()).toBeUndefined();
        });
    });

    describe('debugToClient', function () {
        it('publishes nothing when debug is disabled', function () {
            debugToClient({ config: {} } as any, 'msg');
            expect(red.comms.publish).not.toHaveBeenCalled();
        });

        it('uses z/id as path for regular nodes', function () {
            debugToClient(
                {
                    id: 'n1',
                    z: 'flow1',
                    name: 'name',
                    type: NodeType.Action,
                    config: { debugenabled: true },
                } as any,
                'hello',
                'topic',
            );
            expect(red.comms.publish).toHaveBeenCalledWith(
                PRINT_TO_DEBUG_TOPIC,
                {
                    id: 'n1',
                    msg: 'hello',
                    name: 'name',
                    path: 'flow1/n1',
                    topic: 'topic',
                },
                false,
            );
        });

        it.each([
            NodeType.Server,
            NodeType.EntityConfig,
            NodeType.DeviceConfig,
        ])('uses the node id as path for %s', function (type) {
            debugToClient(
                {
                    id: 'c1',
                    z: 'flow1',
                    type,
                    config: { debugEnabled: true },
                } as any,
                'hello',
            );
            expect(red.comms.publish).toHaveBeenCalledWith(
                PRINT_TO_DEBUG_TOPIC,
                expect.objectContaining({ path: 'c1' }),
                false,
            );
        });
    });
});
