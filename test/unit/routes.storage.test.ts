import { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import storageService from '../../src/common/services/StorageService';
import { setRED } from '../../src/globals';
import { createRoutes } from '../../src/routes';
import { translateKey } from '../helpers/translate';

vi.mock('../../src/common/services/StorageService', () => ({
    default: {
        getStoreInfo: vi.fn(() => ({
            stores: ['memory', 'disk'],
            selectedStore: 'memory',
            defaultStore: 'memory',
            ready: true,
            failed: false,
        })),
        setStore: vi.fn().mockResolvedValue(undefined),
        claimMigrationNotification: vi.fn().mockResolvedValue(true),
    },
}));

describe('storage routes', () => {
    const routes = new Map<string, (...args: any[]) => any>();
    const needsPermission = vi.fn(() => () => undefined);

    beforeEach(() => {
        routes.clear();
        vi.clearAllMocks();
        setRED({
            _: translateKey,
            auth: { needsPermission },
            httpAdmin: {
                get: (path: string, ...handlers: ((...args: any[]) => any)[]) =>
                    routes.set(`GET ${path}`, handlers.at(-1)!),
                post: (
                    path: string,
                    ...handlers: ((...args: any[]) => any)[]
                ) => routes.set(`POST ${path}`, handlers.at(-1)!),
            },
            log: { error: vi.fn() },
        } as unknown as NodeAPI);
        createRoutes();
    });

    it('requires flow read and write permissions', () => {
        expect(needsPermission).toHaveBeenCalledWith('flows.read');
        expect(needsPermission).toHaveBeenCalledWith('flows.write');
        expect(routes.has('GET /homeassistant/storage')).toBe(true);
        expect(routes.has('POST /homeassistant/storage')).toBe(true);
        expect(
            routes.has('POST /homeassistant/storage/migration-notification'),
        ).toBe(true);
    });

    it('rejects unknown store names without changing storage', async () => {
        const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
        await routes.get('POST /homeassistant/storage')!(
            { body: { store: 'unknown' } },
            response,
        );
        expect(response.status).toHaveBeenCalledWith(400);
        expect(storageService.setStore).not.toHaveBeenCalled();
    });

    it.each([
        { name: 'no body', body: undefined },
        { name: 'no store', body: {} },
        { name: 'a store that is not a string', body: { store: 1 } },
        {
            name: 'a confirmation that is not a boolean',
            body: { store: 'disk', persistentAcknowledged: 'yes' },
        },
        {
            name: 'a null confirmation',
            body: { store: 'disk', persistentAcknowledged: null },
        },
    ])('rejects $name without changing storage', async ({ body }) => {
        const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
        await routes.get('POST /homeassistant/storage')!({ body }, response);
        expect(response.status).toHaveBeenCalledWith(400);
        expect(response.json).toHaveBeenCalledWith({
            error: 'Invalid context store',
        });
        expect(storageService.setStore).not.toHaveBeenCalled();
    });

    it.each([undefined, false])(
        'changes the store and returns the store info, confirmation %s',
        async (persistentAcknowledged) => {
            const response = { json: vi.fn() };
            await routes.get('POST /homeassistant/storage')!(
                { body: { store: 'disk', persistentAcknowledged } },
                response,
            );
            expect(storageService.setStore).toHaveBeenCalledWith(
                'disk',
                persistentAcknowledged,
            );
            expect(response.json).toHaveBeenCalledWith(
                expect.objectContaining({ stores: ['memory', 'disk'] }),
            );
        },
    );

    it('returns the store info', () => {
        const response = { json: vi.fn() };
        routes.get('GET /homeassistant/storage')!({}, response);
        expect(response.json).toHaveBeenCalledWith(
            expect.objectContaining({ selectedStore: 'memory' }),
        );
    });

    it('returns an error when the store cannot be changed', async () => {
        vi.mocked(storageService.setStore).mockRejectedValueOnce(
            new Error('failed'),
        );
        const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
        await routes.get('POST /homeassistant/storage')!(
            { body: { store: 'disk' } },
            response,
        );
        expect(response.status).toHaveBeenCalledWith(500);
        expect(response.json).toHaveBeenCalledWith({
            error: 'Unable to change context store',
        });
    });

    it('forwards persistence confirmation for a custom store', async () => {
        const response = { json: vi.fn() };
        await routes.get('POST /homeassistant/storage')!(
            { body: { store: 'disk', persistentAcknowledged: true } },
            response,
        );
        expect(storageService.setStore).toHaveBeenCalledWith('disk', true);
    });

    it('claims the migration notification', async () => {
        const response = { json: vi.fn() };
        await routes.get('POST /homeassistant/storage/migration-notification')!(
            {},
            response,
        );
        expect(response.json).toHaveBeenCalledWith({ show: true });
    });

    it('reports an error if the notification cannot be acknowledged', async () => {
        vi.mocked(
            storageService.claimMigrationNotification,
        ).mockRejectedValueOnce(new Error('settings failed'));
        const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
        await routes.get('POST /homeassistant/storage/migration-notification')!(
            {},
            response,
        );
        expect(response.status).toHaveBeenCalledWith(500);
    });
});
