// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { NodeType } from '../../../src/const';
import { getCurrentVersion } from '../../../src/helpers/migrate';

interface Definition {
    defaults: { version: { value: number } };
}

const definitions = new Map<string, Definition>();

describe('editor node versions', () => {
    beforeAll(async () => {
        vi.useFakeTimers();
        // No version settings: the server exposes none
        vi.stubGlobal('RED', {
            _: (key: string) => key,
            comms: { subscribe: vi.fn() },
            events: { on: vi.fn() },
            nodes: {
                registerType: (type: string, definition: Definition) =>
                    definitions.set(type, definition),
            },
            settings: { get: (_key: string, def: unknown) => def },
            validators: {
                typedInput: vi.fn(),
                regex: vi.fn(),
                number: vi.fn(),
            },
        });
        // Modules that need the whole Node-RED editor page to load
        vi.doMock('../../../src/editor/issues', () => ({
            updateIssues: vi.fn(),
        }));
        vi.doMock('../../../src/editor/sidebar', () => ({
            initSidebar: vi.fn(),
        }));
        vi.doMock('../../../src/editor/haDataSource', () => ({
            registerHaDataSource: vi.fn(),
        }));
        vi.doMock('../../../src/editor/version', () => ({
            setupMigrations: vi.fn(),
            onFlowsChange: vi.fn(),
            onNodesAdd: vi.fn(),
            onNodesRemove: vi.fn(),
            versionCheck: vi.fn(),
            isCurrentVersion: vi.fn(),
            versionCheckOnEditPrepare: vi.fn(),
        }));
        await import('../../../src/editor');
    });

    afterAll(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it.each(Object.values(NodeType))(
        'creates a new %s node at its current version',
        (type) => {
            expect(definitions.get(type)?.defaults.version.value).toBe(
                getCurrentVersion(type),
            );
        },
    );
});
