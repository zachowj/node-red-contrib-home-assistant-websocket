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

        it('passes on a lookup error other than an unset parent', async function () {
            const error = new Error('Invalid property expression');

            await expect(
                resolveAvailable(
                    { getValue: vi.fn().mockRejectedValue(error) } as any,
                    {
                        available: { value: 'a[' },
                        availableType: { value: 'msg' },
                    } as any,
                    {},
                ),
            ).rejects.toBe(error);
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
