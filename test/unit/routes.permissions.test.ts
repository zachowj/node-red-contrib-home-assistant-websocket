import { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setRED } from '../../src/globals';
import { createRoutes } from '../../src/routes';

describe('admin route permissions', () => {
    const permissions = new Map<string, string>();

    beforeEach(() => {
        permissions.clear();
        const register =
            (method: string) =>
            (path: string, ...handlers: unknown[]) => {
                const permission = handlers
                    .map((h) => (h as { permission?: string }).permission)
                    .find(Boolean);
                if (permission)
                    permissions.set(`${method} ${path}`, permission);
            };
        setRED({
            auth: {
                needsPermission: (permission: string) =>
                    Object.assign(() => undefined, { permission }),
            },
            httpAdmin: {
                get: register('GET'),
                post: register('POST'),
                put: register('PUT'),
                delete: register('DELETE'),
            },
            log: { error: vi.fn() },
        } as unknown as NodeAPI);
        createRoutes();
    });

    it.each([
        'POST /homeassistant/issues/hidden',
        'GET /homeassistant/discover',
    ])('registers %s with flows.write', (route) => {
        expect(permissions.get(route)).toBe('flows.write');
    });
});
