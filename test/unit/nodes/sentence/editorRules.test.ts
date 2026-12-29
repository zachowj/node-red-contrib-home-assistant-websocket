import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { editorRules } from '../../../../src/nodes/sentence/editorRules';

beforeAll(() => {
    vi.stubGlobal('RED', { _: (key: string) => key.split(':')[1] });
});
afterAll(() => {
    vi.unstubAllGlobals();
});

describe('sentence editor rules', () => {
    it.each([
        ['fixed', 'ha-sentence.label.response'],
        ['dynamic', 'ha-sentence.label.fallback_response'],
    ])('names a %s response', (triggerResponseType, label) => {
        expect(
            editorRules({ mode: 'trigger', triggerResponseType }),
        ).toMatchObject({ 'node-input-triggerResponse': { label } });
    });

    it.each([
        ['trigger', '0'],
        ['response', '1'],
    ])('gives a %s node %s inputs', (mode, value) => {
        expect(
            editorRules({ mode, triggerResponseType: 'fixed' }).inputs,
        ).toEqual({ value });
    });
});
