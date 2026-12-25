import { enabledLeaves } from './enabledLeaves';
import type { ConditionGroup, Operator } from './types';

const ORDERING: Operator[] = ['gt', 'gte', 'lt', 'lte', 'between'];

/**
 * Whether current state's For is checked: an enabled condition, not inside a
 * disabled group, tests the node entity's state other than by its order.
 */
export function forApplies(root: ConditionGroup | undefined): boolean {
    return enabledLeaves(root).some(
        (leaf) =>
            leaf.condition === 'trigger_entity' &&
            leaf.property === 'state' &&
            !ORDERING.includes(leaf.operator),
    );
}
