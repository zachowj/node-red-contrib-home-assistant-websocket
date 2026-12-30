import { beforeAll, describe, expect, it, vi } from 'vitest';

let inputsRule: typeof import('../../../src/editor/valueEntityRules').inputsRule;
let sensorEditorRules: typeof import('../../../src/editor/valueEntityRules').sensorEditorRules;

beforeAll(async () => {
    vi.stubGlobal('RED', { _: (id: string) => id });
    ({ inputsRule, sensorEditorRules } =
        await import('../../../src/editor/valueEntityRules'));
});

const offered = (mode: string) =>
    (
        sensorEditorRules({ mode })['node-input-outputProperties']
            .valueTypes as {
            value: string;
        }[]
    ).map((type) => (typeof type === 'string' ? type : type.value));

describe('sensor value types', () => {
    it('offers the sent data in set mode', () => {
        expect(offered('set')).toContain('data');
        expect(offered('set')).not.toContain('value');
        expect(offered('set')).not.toContain('attributes');
    });

    it.each(['get', 'listen'])('offers the entity value in %s mode', (mode) => {
        expect(offered(mode)).toEqual(
            expect.arrayContaining(['value', 'previousValue', 'attributes']),
        );
        expect(offered(mode)).not.toContain('data');
    });
});

describe('value entity inputs', () => {
    it.each([
        ['listen', '0'],
        ['get', '1'],
        ['set', '1'],
    ])('gives a %s node %s inputs, in both families', (mode, value) => {
        expect(inputsRule({ mode }).inputs).toEqual({ value });
        expect(sensorEditorRules({ mode }).inputs).toEqual({
            value,
        });
    });
});
