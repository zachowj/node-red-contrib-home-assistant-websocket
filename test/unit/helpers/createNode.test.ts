import { NodeAPI } from 'node-red';
import { describe, expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import storageService from '../../../src/common/services/StorageService';
import { setRED } from '../../../src/globals';
import createNode from '../../../src/helpers/createNode';

describe('createNode', function () {
    it('creates the node and attaches storage', async function () {
        const red = mockDeep<NodeAPI>();
        setRED(red);
        const attach = vi
            .spyOn(storageService, 'attach')
            .mockResolvedValue(undefined);
        const node: any = { error: vi.fn() };
        const config: any = { id: 'n' };

        createNode(node, config);

        expect(red.nodes.createNode).toHaveBeenCalledWith(node, config);
        expect(attach).toHaveBeenCalledWith(node);
        await Promise.resolve();
        expect(node.error).not.toHaveBeenCalled();
    });

    it('reports a storage attach failure with node.error', async function () {
        setRED(mockDeep<NodeAPI>());
        const error = new Error('attach failed');
        vi.spyOn(storageService, 'attach').mockRejectedValue(error);
        const node: any = { error: vi.fn() };

        createNode(node, {} as any);
        await new Promise((resolve) => setImmediate(resolve));

        expect(node.error).toHaveBeenCalledWith(error);
    });
});
