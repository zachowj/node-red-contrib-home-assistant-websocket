import { EventEmitter } from 'events';
import { mkdtemp, rmdir, unlink, writeFile } from 'fs/promises';
import { Node, NodeAPI } from 'node-red';
import { tmpdir } from 'os';
import { join } from 'path';
import { describe, expect, it, vi } from 'vitest';

import storageService, {
    MIGRATION_NOTIFICATION_SETTING,
    PACKAGE_NAME,
    PERSISTENT_STORES_SETTING,
    RuntimeConfig,
    Storage,
    STORE_SETTING,
} from '../../../../src/common/services/StorageService';
import { CONTEXT_KEY } from '../../../../src/common/services/StorageService/ContextStorage';
import { MIGRATION_SETTING } from '../../../../src/common/services/StorageService/ContextStorageMigration';
import { ContextStoreConfiguration } from '../../../../src/common/services/StorageService/ContextStores';
import State from '../../../../src/common/State';
import { setRED } from '../../../../src/globals';
import { BaseNode } from '../../../../src/types/nodes';

function createRuntime(initialStore: string | null = 'memory') {
    const values = new Map<string, unknown>([[MIGRATION_SETTING, true]]);
    if (initialStore !== null) values.set(STORE_SETTING, initialStore);
    const stores = new Map<string, unknown>();
    const settings = {
        userDir: '/tmp',
        contextStorage: {
            memory: { module: 'memory' },
            disk: { module: 'localfilesystem' },
            custom: { module: 'custom-store' },
        } as ContextStoreConfiguration | undefined,
        get: (key: string) => values.get(key),
        set: vi.fn(async (key: string, value: unknown) => {
            values.set(key, value);
        }),
    };
    const log = { warn: vi.fn(), info: vi.fn(), error: vi.fn() };
    setRED({
        settings,
        log,
    } as unknown as NodeAPI);
    const node = new EventEmitter() as BaseNode;
    node.id = 'node.1';
    node.error = vi.fn();
    node.context = (() => ({
        global: {
            get: (
                _key: string,
                store: string,
                callback: (error: null, value: unknown) => void,
            ) => queueMicrotask(() => callback(null, stores.get(store))),
            set: (
                _key: string,
                value: unknown,
                store: string,
                callback: (error: null) => void,
            ) =>
                queueMicrotask(() => {
                    stores.set(store, structuredClone(value));
                    callback(null);
                }),
        },
    })) as Node['context'];
    return { node, values, stores, settings, log };
}

describe('storage service', () => {
    it('has no notices before it is attached', () => {
        expect(new Storage().getNotices()).toEqual({
            dismissed: {},
            inputs: {},
        });
    });

    it('persists and atomically claims the completed import notification', async () => {
        const directory = await mkdtemp(join(tmpdir(), 'ha-import-test-'));
        const filename = join(directory, `${PACKAGE_NAME}.json`);
        try {
            await writeFile(filename, JSON.stringify({ nodes: {} }));
            const { node, values, settings } = createRuntime('disk');
            settings.userDir = directory;
            values.delete(MIGRATION_SETTING);
            const storage = new Storage();
            await storage.attach(node);

            expect(values.get(MIGRATION_NOTIFICATION_SETTING)).toBe(true);
            const restarted = new Storage();
            await restarted.attach(node);
            expect(restarted.getStoreInfo().migrationNotificationPending).toBe(
                true,
            );
            expect(
                await Promise.all([
                    restarted.claimMigrationNotification(),
                    restarted.claimMigrationNotification(),
                ]),
            ).toEqual([true, false]);
            expect(values.get(MIGRATION_NOTIFICATION_SETTING)).toBe(false);
            expect(
                new Storage().getStoreInfo().migrationNotificationPending,
            ).toBe(false);
        } finally {
            await unlink(filename);
            await rmdir(directory);
        }
    });

    it('does not claim a pending import until a persistent store is selected', async () => {
        const { node, values } = createRuntime();
        values.set(MIGRATION_SETTING, false);
        values.set(MIGRATION_NOTIFICATION_SETTING, true);
        const storage = new Storage();
        await storage.attach(node);

        expect(await storage.claimMigrationNotification()).toBe(false);
        expect(values.get(MIGRATION_NOTIFICATION_SETTING)).toBe(true);
        await storage.setStore('disk');
        expect(await storage.claimMigrationNotification()).toBe(true);
    });

    it('preserves the notification if acknowledging it fails', async () => {
        const { node, values, settings } = createRuntime('disk');
        values.set(MIGRATION_NOTIFICATION_SETTING, true);
        const storage = new Storage();
        await storage.attach(node);
        settings.set.mockRejectedValueOnce(new Error('settings failed'));

        await expect(storage.claimMigrationNotification()).rejects.toThrow(
            'settings failed',
        );
        expect(values.get(MIGRATION_NOTIFICATION_SETTING)).toBe(true);
        expect(await storage.claimMigrationNotification()).toBe(true);
    });

    it('warns when the selected store is not known to persist data', async () => {
        const { log } = createRuntime('memory');
        await new Storage().init();
        expect(log.warn).toHaveBeenCalledOnce();
        expect(log.info).not.toHaveBeenCalled();
    });

    it('logs the selected localfilesystem store without a persistence warning', async () => {
        const { log } = createRuntime('disk');
        await new Storage().init();
        expect(log.info).toHaveBeenCalledOnce();
        expect(log.warn).not.toHaveBeenCalled();
    });

    it('imports the old storage file into the only localfilesystem store when none is selected', async () => {
        const directory = await mkdtemp(join(tmpdir(), 'ha-import-test-'));
        const filename = join(directory, `${PACKAGE_NAME}.json`);
        try {
            await writeFile(
                filename,
                JSON.stringify({ nodes: { node_1: { isEnabled: false } } }),
            );
            const { node, values, stores, settings, log } = createRuntime(null);
            settings.userDir = directory;
            values.delete(MIGRATION_SETTING);
            const storage = new Storage();
            await storage.attach(node);

            expect(log.info).toHaveBeenCalledWith(
                'Home Assistant state uses Node-RED context store "disk".',
            );
            expect(log.warn).not.toHaveBeenCalled();
            expect(stores.get('disk')).toMatchObject({
                nodes: { node_1: { isEnabled: false } },
            });
            expect(values.get(MIGRATION_SETTING)).toBe(true);
            expect(values.has(STORE_SETTING)).toBe(false);
            expect(storage.getStoreInfo()).toMatchObject({
                selectedStore: 'disk',
                defaultStore: 'memory',
            });
        } finally {
            await unlink(filename);
            await rmdir(directory);
        }
    });

    it.each<[string, ContextStoreConfiguration | undefined, string]>([
        ['there is no context storage configuration', undefined, 'memory'],
        [
            'there is no localfilesystem store',
            {
                memory: { module: 'memory' },
                custom: { module: 'custom-store' },
            },
            'memory',
        ],
        [
            'there is more than one localfilesystem store',
            {
                memory: { module: 'memory' },
                disk: { module: 'localfilesystem' },
                backup: { module: 'localfilesystem' },
            },
            'memory',
        ],
        [
            'the default store is not a memory store',
            {
                default: { module: 'custom-store' },
                disk: { module: 'localfilesystem' },
            },
            'default',
        ],
    ])(
        'uses the default store when %s',
        async (_name, configuration, expected) => {
            const { settings } = createRuntime(null);
            settings.contextStorage = configuration;
            const storage = new Storage();
            await storage.init();

            expect(storage.getStoreInfo().selectedStore).toBe(expected);
        },
    );

    it('never replaces a memory store selected by the user', async () => {
        createRuntime('memory');
        const storage = new Storage();
        await storage.init();

        expect(storage.getStoreInfo().selectedStore).toBe('memory');
    });

    it('does not save the automatic store as selected if saving another one fails', async () => {
        const { node, values, settings } = createRuntime(null);
        const storage = new Storage();
        await storage.attach(node);
        settings.set.mockRejectedValueOnce(new Error('settings failed'));

        await expect(storage.setStore('custom')).rejects.toThrow(
            'settings failed',
        );
        expect(values.get(STORE_SETTING)).toBeUndefined();
        expect(storage.getStoreInfo().selectedStore).toBe('disk');
    });

    it('restores legacy node identifiers and copies live values when switching stores', async () => {
        const { node, stores, values } = createRuntime();
        stores.set('memory', {
            nodes: { node_1: { isEnabled: false, lastPayload: { state: 42 } } },
            issues: { hidden: ['issue'] },
        });
        const storage = new Storage();
        await storage.init();
        await storage.attach(node);
        expect(storage.getStoreInfo().persistenceConfirmed).toBe(false);
        expect(storage.getNodeData('node.1', 'isEnabled')).toBe(false);
        expect(storage.getNodeData('node.1', 'lastPayload')).toEqual({
            state: 42,
        });
        await Promise.all([
            storage.saveNodeData('node.1', 'isEnabled', true),
            storage.setStore('disk'),
        ]);
        expect(storage.getStoreInfo().persistenceConfirmed).toBe(true);
        await storage.saveIssues({ new: ['tagId'] });
        expect(stores.get('disk')).toEqual({
            nodes: { node_1: { isEnabled: true, lastPayload: { state: 42 } } },
            issues: { hidden: [], hiddenTypes: { new: ['tagId'] } },
        });
        expect(values.get(STORE_SETTING)).toBe('disk');
        expect(CONTEXT_KEY).toBe('nodeRedHomeAssistantStorage');
    });

    it('has no hidden issues before a store is attached', () => {
        const storage = new Storage();
        expect(storage.getHiddenTypes()).toEqual({});
    });

    it('loads hidden issue types, stored with or without them', async () => {
        const { node, stores } = createRuntime();
        stores.set('memory', { nodes: {}, issues: { hidden: ['old'] } });
        const storage = new Storage();
        await storage.init();
        await storage.attach(node);
        expect(storage.getIssues()).toEqual(['old']);
        expect(storage.getHiddenTypes()).toEqual({});

        await storage.saveIssues({ old: ['tagId', 'later'] });
        await storage.setStore('disk');

        expect(storage.getIssues()).toEqual([]);
        expect(storage.getHiddenTypes()).toEqual({ old: ['tagId', 'later'] });
        expect(stores.get('disk')).toMatchObject({
            issues: {
                hidden: [],
                hiddenTypes: { old: ['tagId', 'later'] },
            },
        });
    });

    it('allows selecting a replacement after a configured store disappears', async () => {
        const { node, values } = createRuntime('removed');
        const storage = new Storage();
        await storage.init();
        await expect(storage.attach(node)).rejects.toThrow(
            'Unknown Node-RED context store',
        );
        expect(storage.getStoreInfo().failed).toBe(true);
        await storage.setStore('disk');
        expect(values.get(STORE_SETTING)).toBe('disk');
        expect(storage.getStoreInfo()).toMatchObject({
            selectedStore: 'disk',
            ready: false,
            failed: true,
        });
    });

    it('saves and revokes persistence confirmation for a custom store', async () => {
        const { node, values } = createRuntime();
        const storage = new Storage();
        await storage.init();
        await storage.attach(node);

        await storage.setStore('custom', true);
        expect(values.get(PERSISTENT_STORES_SETTING)).toEqual(['custom']);
        expect(storage.getStoreInfo()).toMatchObject({
            selectedStore: 'custom',
            persistenceConfirmed: true,
            persistenceAcknowledged: true,
        });

        await storage.setStore('custom', false);
        expect(values.get(PERSISTENT_STORES_SETTING)).toEqual([]);
        expect(storage.getStoreInfo()).toMatchObject({
            persistenceConfirmed: false,
            persistenceAcknowledged: false,
        });
    });

    it('does not allow the memory store to be acknowledged as persistent', async () => {
        createRuntime();
        const storage = new Storage();
        await storage.init();

        await expect(storage.setStore('memory', true)).rejects.toThrow(
            'cannot persist data across restarts',
        );
    });

    it('waits for a pending selection before initializing the first node', async () => {
        const { node, settings, stores } = createRuntime();
        let release!: () => void;
        const saved = new Promise<void>((resolve) => {
            release = resolve;
        });
        settings.set.mockImplementation(async () => saved);
        const storage = new Storage();
        await storage.init();
        const selection = storage.setStore('disk');
        await Promise.resolve();
        const initialization = storage.attach(node);
        release();
        await Promise.all([selection, initialization]);
        expect(stores.has('disk')).toBe(true);
        expect(stores.has('memory')).toBe(false);
        expect(storage.getStoreInfo().selectedStore).toBe('disk');
        expect(storage.getStoreInfo().persistenceConfirmed).toBe(true);
    });

    it('completes migration after copying the pending memory data to localfilesystem', async () => {
        const { node, values, stores } = createRuntime();
        values.set(MIGRATION_SETTING, false);
        stores.set('memory', {
            nodes: { node_1: { isEnabled: false, lastPayload: { state: 42 } } },
            issues: { hidden: [] },
        });
        const storage = new Storage();
        await storage.init();
        await storage.attach(node);
        expect(storage.getStoreInfo().migrationPending).toBe(true);

        await storage.setStore('disk');

        expect(stores.get('disk')).toMatchObject({
            nodes: { node_1: { isEnabled: false, lastPayload: { state: 42 } } },
        });
        expect(values.get(MIGRATION_SETTING)).toBe(true);
        expect(storage.getStoreInfo().migrationPending).toBe(false);
    });

    it('restores the selected setting if saving it fails', async () => {
        const { node, values, stores, settings } = createRuntime();
        const storage = new Storage();
        await storage.init();
        await storage.attach(node);
        settings.set.mockImplementationOnce(async (key, value) => {
            values.set(key, value);
            throw new Error('settings failed');
        });
        await expect(storage.setStore('disk')).rejects.toThrow(
            'settings failed',
        );
        expect(values.get(STORE_SETTING)).toBe('memory');
        await storage.saveIssues({ saved: ['tagId'] });
        expect(stores.get('memory')).toMatchObject({
            issues: { hidden: [], hiddenTypes: { saved: ['tagId'] } },
        });
        expect(storage.getStoreInfo().selectedStore).toBe('memory');
    });

    it('does not expose default-enabled state while an async store is loading', async () => {
        const { node, stores } = createRuntime();
        stores.set('memory', {
            nodes: {
                node_1: { isEnabled: false, lastPayload: { state: 42 } },
                node_2: { isEnabled: true },
            },
            issues: { hidden: [] },
        });
        const earlyEvent = storageService
            .whenReady()
            .then(() => secondState.isEnabled());
        const state = new State(node);
        const secondNode = new EventEmitter() as BaseNode;
        secondNode.id = 'node.2';
        secondNode.error = vi.fn();
        const secondState = new State(secondNode);
        const changed = vi.fn();
        const done = vi.fn();
        (secondNode as unknown as EventEmitter).on('state_changed', changed);
        secondNode.emit('close', false, done);
        expect(state.isEnabled()).toBe(false);
        expect(state.getLastPayload()).toBeUndefined();
        await state.ready;
        expect(await earlyEvent).toBe(true);
        await secondState.ready;
        expect(secondState.isClosed()).toBe(true);
        expect(done).toHaveBeenCalledOnce();
        expect(changed).not.toHaveBeenCalled();
        expect(state.isEnabled()).toBe(false);
        expect(state.getLastPayload()).toEqual({ state: 42 });
        const save = state.setEnabled(true);
        expect(state.isEnabled()).toBe(true);
        await save;
    });

    it.each([
        {
            name: 'all of it',
            restoreRuntimeConfig: (stored: RuntimeConfig) => stored,
            restored: { icon: { value: 'a' }, max_value: { value: 200 } },
        },
        {
            name: 'part of it',
            restoreRuntimeConfig: ({ icon }: RuntimeConfig) => ({ icon }),
            restored: { icon: { value: 'a' } },
        },
        {
            name: 'none of it',
            restoreRuntimeConfig: undefined,
            restored: undefined,
        },
    ])(
        'restores the runtime config after a deploy: $name',
        async ({ restoreRuntimeConfig, restored }) => {
            const { node } = createRuntime();
            const before = new State(node, {
                restoreRuntimeConfig: (stored) => stored,
            });
            await before.ready;
            await before.setEnabled(false);
            await before.setRuntimeConfig({
                icon: { value: 'a' },
                max_value: { value: 200 },
            });

            const after = new State(node, { restoreRuntimeConfig });
            expect(after.getRuntimeConfig()).toEqual(restored);
            // Saves are queued, so this one is done after the deletion
            await after.setLastPayload({ state: 1 });

            expect(storageService.getNodeData(node.id)).toEqual({
                isEnabled: false,
                lastPayload: { state: 1 },
                ...(restored && { runtimeConfig: restored }),
            });
        },
    );

    it('keeps the runtime config in memory when it is not stored', async () => {
        const { node } = createRuntime();
        node.id = 'memory.only';
        const state = new State(node);
        await state.setEnabled(true);

        await state.setRuntimeConfig({ max_value: { value: 200 } });

        expect(state.getRuntimeConfig()).toEqual({ max_value: { value: 200 } });
        expect(storageService.getNodeData(node.id)).toEqual({
            isEnabled: true,
        });
        expect(new State(node).getRuntimeConfig()).toBeUndefined();
    });

    it('reports a runtime config that cannot be saved', async () => {
        const { node } = createRuntime();
        node.error = vi.fn();
        const state = new State(node, {
            restoreRuntimeConfig: (stored) => stored,
        });
        await state.ready;
        vi.spyOn(storageService, 'saveNodeData').mockRejectedValueOnce(
            new Error('disk full'),
        );

        await state.setRuntimeConfig({ max_value: { value: 200 } });

        expect(node.error).toHaveBeenCalledWith(new Error('disk full'));
    });
});
