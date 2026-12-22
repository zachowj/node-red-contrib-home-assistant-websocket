import type { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import issueService from '../../src/common/services/IssueService';
import storageService from '../../src/common/services/StorageService';
import { NodeType } from '../../src/const';
import entryPoint from '../../src/index';
import { createRoutes } from '../../src/routes';

vi.mock('../../src/common/services/StorageService', () => ({
    default: { init: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('../../src/common/services/IssueService', () => ({
    default: { init: vi.fn() },
}));
vi.mock('../../src/routes', () => ({ createRoutes: vi.fn() }));

function createRED() {
    const registerType = vi.fn();
    const info = vi.fn();
    const RED = {
        nodes: { registerType },
        log: { info },
        settings: {},
    } as unknown as NodeAPI;
    return { RED, registerType, info };
}

describe('plugin entry point', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('registers every node type exactly once with a constructor', async () => {
        const { RED, registerType } = createRED();

        await entryPoint(RED);

        const registered = registerType.mock.calls.map((c) => c[0]);
        expect([...registered].sort()).toEqual(Object.values(NodeType).sort());
        expect(new Set(registered).size).toBe(registered.length);
        for (const call of registerType.mock.calls) {
            expect(call[1]).toBeTypeOf('function');
        }
    });

    it('initializes storage, issues and routes, then logs', async () => {
        const { RED, info } = createRED();

        await entryPoint(RED);

        expect(storageService.init).toHaveBeenCalledOnce();
        expect(issueService.init).toHaveBeenCalledOnce();
        expect(createRoutes).toHaveBeenCalledOnce();
        expect(info).toHaveBeenCalledWith(
            expect.stringContaining('nodes initialized'),
        );
    });
});
