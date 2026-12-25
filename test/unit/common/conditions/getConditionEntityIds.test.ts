import { describe, expect, it } from 'vitest';

import { getConditionEntityIds } from '../../../../src/common/conditions/getConditionEntityIds';
import type { ConditionGroup } from '../../../../src/common/conditions/types';

const comparison = {
    property: 'state',
    operator: 'is',
    values: [{ value: 'on', valueType: 'str' }],
} as const;

describe('getConditionEntityIds', () => {
    it('names the entities of Entity conditions only', () => {
        const root = {
            condition: 'and',
            conditions: [
                { condition: 'trigger_entity', ...comparison },
                {
                    condition: 'or',
                    conditions: [
                        {
                            condition: 'entity',
                            entity: 'light.a',
                            ...comparison,
                        },
                    ],
                },
            ],
        } as unknown as ConditionGroup;

        expect(getConditionEntityIds(root)).toEqual(['light.a']);
    });

    it('names none without conditions', () => {
        expect(getConditionEntityIds(undefined)).toEqual([]);
    });
});
