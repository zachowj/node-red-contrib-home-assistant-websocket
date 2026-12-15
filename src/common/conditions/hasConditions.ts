import type { ConditionGroup } from './types';

/**
 * Whether a tree has anything in it, enabled or not. A node with conditions has
 * a pass and a fail output.
 */
export function hasConditions(root: ConditionGroup | undefined): boolean {
    return !!root?.conditions.length;
}
