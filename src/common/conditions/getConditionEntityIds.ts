import { enabledLeaves } from './enabledLeaves';
import type { ConditionGroup } from './types';

/**
 * The entities named by a tree's Entity conditions, leaving out what is disabled
 * or inside a disabled group.
 */
export function getConditionEntityIds(
    root: ConditionGroup | undefined,
): string[] {
    return enabledLeaves(root).flatMap((leaf) =>
        leaf.condition === 'entity' ? [leaf.entity] : [],
    );
}
