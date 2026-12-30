import { NodeAPI } from 'node-red';
import { describe, expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { setRED } from '../../../src/globals';
import { resolveAvailable } from '../../../src/helpers/entityAvailable';

describe('entityAvailable helpers', function () {
    describe('resolveAvailable errors', function () {
        const resolveRaw = (raw: unknown) =>
            resolveAvailable(
                { getValue: vi.fn().mockResolvedValue(raw) } as any,
                { available: { value: 'x' } } as any,
                {},
            );

        it('shows an unserializable value with String()', async function () {
            const red = mockDeep<NodeAPI>();
            red._.mockImplementation(
                ((key: string, params: any) =>
                    `${key}:${params?.value}`) as any,
            );
            setRED(red);

            await expect(resolveRaw(BigInt(7))).rejects.toThrow(
                'home-assistant.error.invalid_available:7',
            );
        });

        it('shows a JSON value for objects', async function () {
            const red = mockDeep<NodeAPI>();
            red._.mockImplementation(
                ((key: string, params: any) =>
                    `${key}:${params?.value}`) as any,
            );
            setRED(red);

            await expect(resolveRaw({ a: 1 })).rejects.toThrow(
                'home-assistant.error.invalid_available:{"a":1}',
            );
        });
    });
});
