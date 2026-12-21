import { NodeAPI, NodeDef } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { setRED } from '../../../../src/globals';
import entityNode from '../../../../src/nodes/entity';
import locale from '../../../../src/nodes/entity/locale.json';

const config = {
    id: 'e1',
    type: 'ha-entity',
    name: 'Temp',
    version: 3,
    server: 's1',
    entityType: 'sensor',
} as NodeDef;

describe('retired ha-entity node', function () {
    const RED = mock<NodeAPI>({
        nodes: { createNode: vi.fn() },
        // Translations read as their keys
        _: (key: string) => key,
    });
    const node = { status: vi.fn(), error: vi.fn(), on: vi.fn() };

    beforeEach(function () {
        vi.clearAllMocks();
        setRED(RED);
        entityNode.call(node as any, config);
    });

    it('should be created as a Node-RED node', function () {
        expect(RED.nodes.createNode).toHaveBeenCalledWith(node, config);
    });

    it('should show an error status', function () {
        expect(node.status).toHaveBeenCalledWith({
            fill: 'red',
            shape: 'dot',
            text: 'ha-entity.retired.status',
        });
    });

    it('should log how to convert it, with a link to the Scrubber', function () {
        expect(node.error).toHaveBeenCalledExactlyOnceWith(
            'ha-entity.retired.log',
        );
        const message = locale['ha-entity'].retired.log;
        expect(message).toContain('Update HA Nodes');
        expect(message).toContain(
            'https://zachowj.github.io/node-red-contrib-home-assistant-websocket/scrubber/',
        );
    });

    it('should not listen for messages or anything else', function () {
        expect(node.on).not.toHaveBeenCalled();
    });
});
