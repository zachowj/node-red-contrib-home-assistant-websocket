import { describe, expect, it } from 'vitest';

import type {
    Constraint,
    CustomOutput,
} from '../../../../src/nodes/trigger-state/const';
import {
    inputCount,
    savedConstraints,
    savedOutputs,
} from '../../../../src/nodes/trigger-state/editorSave';

const paths = [
    ['current_state', 'typed', 'new_state.state'],
    ['previous_state', '', 'old_state.state'],
    ['property', 'attributes.a', 'attributes.a'],
];

describe('trigger-state save', () => {
    it('has an input when it is enabled', () => {
        expect(inputCount(true)).toBe('1');
        expect(inputCount(false)).toBe('0');
    });

    it.each(paths)(
        'stores the path of a condition on %s',
        (propertyType, propertyValue, saved) => {
            const [row] = savedConstraints([
                { propertyType, propertyValue } as Constraint,
            ]);

            expect(row.propertyValue).toBe(saved);
        },
    );

    it.each([...paths, ['always', '', '']])(
        'stores the path of an output on %s',
        (comparatorPropertyType, comparatorPropertyValue, saved) => {
            const [row] = savedOutputs([
                {
                    comparatorPropertyType,
                    comparatorPropertyValue,
                } as CustomOutput,
            ]);

            expect(row.comparatorPropertyValue).toBe(saved);
        },
    );
});
