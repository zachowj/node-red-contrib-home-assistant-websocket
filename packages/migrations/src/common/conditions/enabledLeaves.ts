import type { Condition, ConditionGroup, LeafCondition } from './types';

/** A tree's leaves, leaving out what is disabled or inside a disabled group. */
export function enabledLeaves(
    root: ConditionGroup | undefined,
): LeafCondition[] {
    const leaves = (condition: Condition): LeafCondition[] => {
        if (condition.enabled === false) return [];
        switch (condition.condition) {
            case 'and':
            case 'or':
            case 'not':
                return ([] as LeafCondition[]).concat(
                    ...condition.conditions.map(leaves),
                );
            default:
                return [condition];
        }
    };
    return root ? leaves(root) : [];
}
