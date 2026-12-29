import { describe, expect, it } from 'vitest';

import type { ConditionGroup } from '../../../../src/common/conditions/types';
import { editorRules } from '../../../../src/nodes/current-state/editorRules';

const hidden = (tree: ConditionGroup | undefined) =>
    editorRules({ 'current-state-conditions': tree })['for-row'].hidden;

const tree = (operator: string) =>
    ({
        condition: 'and',
        conditions: [
            { condition: 'trigger_entity', property: 'state', operator },
        ],
    }) as ConditionGroup;

describe('current-state editor rules', () => {
    it('shows For only where it applies', () => {
        expect(hidden(tree('is'))).toBe(false);
        expect(hidden(tree('gt'))).toBe(true);
        expect(hidden(undefined)).toBe(true);
    });
});
