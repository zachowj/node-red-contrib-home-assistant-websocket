import { describe, expect, it } from 'vitest';

import { editorRules } from '../../../../src/nodes/wait-until/editorRules';

const rules = (comparator: string) => editorRules({ comparator });

const types = (comparator: string) =>
    (
        rules(comparator)['node-input-value'].types as (
            string | { value: string }
        )[]
    ).map((type) => (typeof type === 'string' ? type : type.value));

const any = [
    'str',
    'num',
    'bool',
    're',
    'jsonata',
    'msg',
    'flow',
    'global',
    'entity',
];
const ordered = ['num', 'jsonata', 'msg', 'flow', 'global', 'entity'];
const contains = ['str', 'jsonata', 'msg', 'flow', 'global'];

describe('wait-until editor rules', () => {
    it.each([
        ['is', any],
        ['is_not', any],
        ['lt', ordered],
        ['lte', ordered],
        ['gt', ordered],
        ['gte', ordered],
        ['includes', contains],
        ['does_not_include', contains],
        ['jsonata', ['jsonata']],
        ['', any],
    ])('offers the value types of %j', (comparator, expected) => {
        expect(types(comparator)).toEqual(expected);
    });

    it('disables the property only for a JSONata comparator', () => {
        expect(rules('jsonata')['node-input-property']).toEqual({
            disabled: true,
        });
        expect(rules('is')['node-input-property']).toEqual({
            disabled: false,
        });
    });
});
