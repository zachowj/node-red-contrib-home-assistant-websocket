import { describe, expect, it } from 'vitest';

import { forApplies } from '../../../../src/common/conditions/forApplies';
import type {
    Condition,
    ConditionGroup,
    Operator,
} from '../../../../src/common/conditions/types';

const nodeEntity = (
    operator: Operator,
    property = 'state',
    value = 'on',
): Condition => ({
    condition: 'trigger_entity',
    state: 'new',
    property,
    operator,
    values: [{ value, valueType: 'str' }],
});

const isOn = nodeEntity('is');
const brightness = nodeEntity('gt', 'attributes.brightness', '50');
const over20 = nodeEntity('gt', 'state', '20');
const jsonata: Condition = { condition: 'jsonata', expression: 'true' };
const otherEntity: Condition = {
    condition: 'entity',
    entity: 'light.kitchen',
    property: 'state',
    operator: 'is',
    values: [{ value: 'on', valueType: 'str' }],
};
const context = (propertyType: 'flow' | 'msg'): Condition => ({
    condition: 'context',
    property: 'state',
    propertyType,
    operator: 'is',
    values: [{ value: 'on', valueType: 'str' }],
});

const group = (
    condition: ConditionGroup['condition'],
    ...conditions: Condition[]
): ConditionGroup => ({ condition, conditions });

describe('forApplies', () => {
    it.each([
        ['state is on', group('and', isOn), true],
        [
            'state is on and brightness > 50',
            group('and', isOn, brightness),
            true,
        ],
        ['state is on or state > 20', group('or', isOn, over20), true],
        ['state > 20', group('and', over20), false],
        ['JSONata only', group('and', jsonata), false],
        [
            'attributes, other entities, context and msg only',
            group(
                'and',
                nodeEntity('is', 'attributes.brightness'),
                otherEntity,
                context('flow'),
                context('msg'),
            ),
            false,
        ],
        ['no conditions', group('and'), false],
    ])('%s', (_, root, applies) => {
        expect(forApplies(root)).toBe(applies);
    });

    it.each<Operator>(['gt', 'gte', 'lt', 'lte', 'between'])(
        'ignores an ordering test of the state with %s',
        (operator) => {
            expect(forApplies(group('and', nodeEntity(operator)))).toBe(false);
        },
    );

    it.each<Operator>([
        'is_not',
        'in',
        'not_in',
        'contains',
        'starts_with',
        'ends_with',
        'regex',
        'is_true',
        'is_false',
    ])('applies to a test of the state with %s', (operator) => {
        expect(forApplies(group('and', nodeEntity(operator)))).toBe(true);
    });

    it('looks inside not and nested groups', () => {
        expect(forApplies(group('and', group('not', isOn)))).toBe(true);
    });

    it.each([
        ['a disabled condition', group('and', { ...isOn, enabled: false })],
        [
            'a condition in a disabled group',
            group('and', { ...group('or', isOn), enabled: false }),
        ],
        ['a disabled root', { ...group('and', isOn), enabled: false }],
    ])('ignores %s', (_, root) => {
        expect(forApplies(root)).toBe(false);
    });

    it('has nothing to apply to without a tree', () => {
        expect(forApplies(undefined)).toBe(false);
    });
});
