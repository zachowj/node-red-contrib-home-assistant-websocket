import { NodeAPI } from 'node-red';
import { describe, expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { setRED } from '../../../src/globals';
import {
    companionSupportsInputEntity,
    companionSupportsSensorEntityAvailable,
    isDefaultAvailableConfig,
    resolveAvailable,
} from '../../../src/helpers/entityAvailable';

describe('entityAvailable helpers', function () {
    it('treats bool/true as the default Available config', function () {
        expect(isDefaultAvailableConfig('true', 'bool')).toBe(true);
        expect(isDefaultAvailableConfig('false', 'bool')).toBe(false);
        expect(isDefaultAvailableConfig('payload.connected', 'msg')).toBe(
            false,
        );
    });

    it('requires companion 4.2.4+ for custom Available', function () {
        expect(companionSupportsSensorEntityAvailable('0.0.0')).toBe(false);
        expect(companionSupportsSensorEntityAvailable('4.2.3')).toBe(false);
        expect(companionSupportsSensorEntityAvailable('4.2.4')).toBe(true);
        expect(companionSupportsSensorEntityAvailable('4.3.0')).toBe(true);
    });

    it('requires companion 5.1.0+ for input entity features', function () {
        expect(companionSupportsInputEntity('0.0.0')).toBe(false);
        expect(companionSupportsInputEntity('5.0.0')).toBe(false);
        expect(companionSupportsInputEntity('5.1.0')).toBe(true);
        expect(companionSupportsInputEntity('5.2.0')).toBe(true);
    });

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
