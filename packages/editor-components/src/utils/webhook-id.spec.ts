import { afterEach, describe, expect, it, vi } from 'vitest';

import generateWebhookId from './webhook-id.js';

/** Hands out `bytes` over and over, across draws. */
function stubRandom(bytes: number[]) {
    let next = 0;
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
        const out = array as Uint8Array;
        out.forEach((_, i) => (out[i] = bytes[next++ % bytes.length]));
        return array;
    });
}

afterEach(() => vi.restoreAllMocks());

describe('generateWebhookId', () => {
    it('gives 32 letters and digits', () => {
        expect(generateWebhookId()).toMatch(/^[A-Za-z0-9]{32}$/);
    });

    it('gives another id each time', () => {
        expect(generateWebhookId()).not.toBe(generateWebhookId());
    });

    // 248 is the first byte past the last full round of the 62 characters
    it('skips the bytes that would favour some characters', () => {
        stubRandom([248, 0, 255, 26, 52, 62]);

        expect(generateWebhookId()).toBe('Aa0A'.repeat(8));
    });
});
