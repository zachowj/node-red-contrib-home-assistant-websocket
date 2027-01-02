// An upgrade notice says a node may behave differently since a release. A
// migration saves the ids on the node, and the server's upgrade, the editor's
// and "Update HA Nodes" all read them here.

import { enabledLeaves } from './common/conditions/enabledLeaves';
import {
    comparisonToCondition,
    type OldComparison,
} from './common/conditions/ifStateToConditions';
import { isNullable, isRegistryCondition } from './common/conditions/registry';
import type { ConditionGroup, Operator } from './common/conditions/types';

export type UpgradeNotice =
    | 'blank-entity'
    | 'client-events'
    | 'conditions'
    | 'habool-rows'
    | 'pre1-for'
    | 'state-rules';

/** The notices of a node at its current version. */
export function upgradeNoticesOf(node: Record<string, any>): UpgradeNotice[] {
    return [
        ...(node.upgradeNotices ?? []),
        // Kept as long as the option is on, so it isn't saved as a notice
        ...(node.pre1For ? (['pre1-for'] as const) : []),
    ];
}

/** `node` with the notices that apply to it added. */
export function addNotices<T extends Record<string, any>>(
    node: T,
    ...notices: (UpgradeNotice | false)[]
): T & { upgradeNotices: UpgradeNotice[] } {
    return {
        ...node,
        upgradeNotices: [
            ...(node.upgradeNotices ?? []),
            ...notices.filter((notice): notice is UpgradeNotice => !!notice),
        ],
    };
}

// Value types whose value is only known when the node runs
const lookedUp = ['msg', 'flow', 'global', 'jsonata'];

/** Whether an operator compares otherwise than 0.x did with these values. */
function comparesDifferently(
    operator: Operator,
    property: string,
    values: { value: unknown; valueType: string }[],
    cast?: string,
    // get entities failed a missing property before too
    missingFails = true,
): boolean {
    if (cast === 'number' || cast === 'boolean') return true;

    const types = values.map(({ valueType }) => valueType);
    // Other properties may be missing, or hold something else than text
    const alwaysText = property === 'state' || property === 'entity_id';
    // A missing property fails now, also a negated test
    const canBeMissing = missingFails && !alwaysText;
    // Values that can be of another type than the text they were compared with
    const unknownTypes = [...lookedUp, 'entity', 'prevEntity'];

    switch (operator) {
        case 'is_true':
        case 'is_false':
            return true;
        case 'gt':
        case 'gte':
        case 'lt':
        case 'lte':
        case 'between':
            return types.some((type) => type !== 'num');
        case 'is':
        case 'is_not':
            return (
                (operator === 'is_not' && canBeMissing) ||
                // No number equals an entity ID, as a state can. A missing
                // parent of a msg property was an error before
                types.some((type) =>
                    (property === 'entity_id'
                        ? ['msg']
                        : unknownTypes
                    ).includes(type),
                )
            );
        case 'in':
        case 'not_in':
            return (
                (operator === 'not_in' && canBeMissing) ||
                // A typed list was text, and is now numbers or booleans
                types.some((type) =>
                    [...unknownTypes, 'num', 'bool'].includes(type),
                )
            );
        case 'starts_with':
            // Anything but text failed before
            return !alwaysText;
        case 'regex':
            return values[0]?.value === '';
        default:
            return false;
    }
}

export function conditionsDiffer(
    root: ConditionGroup | undefined,
    missingFails?: boolean,
): boolean {
    return enabledLeaves(root).some(
        (leaf) =>
            leaf.condition !== 'jsonata' &&
            !isRegistryCondition(leaf) &&
            comparesDifferently(
                leaf.operator,
                leaf.property,
                leaf.values,
                leaf.cast,
                missingFails,
            ),
    );
}

// The get entities operators that are tested the way conditions test them
const ruleOperators = [
    'is',
    'is_not',
    'lt',
    'lte',
    'gt',
    'gte',
    'includes',
    'does_not_include',
    'cont',
    'starts_with',
    'regex',
    'is_true',
    'is_false',
];

const isStateRule = ({ condition }: { condition?: string }) =>
    condition === undefined || condition === 'state_object';

export function stateRulesDiffer(rules: any[] | undefined): boolean {
    return (rules ?? []).some(
        (rule) =>
            isStateRule(rule) &&
            ruleOperators.includes(rule.logic) &&
            conditionsDiffer(
                {
                    condition: 'and',
                    conditions: [
                        comparisonToCondition({
                            property: rule.property,
                            operator: rule.logic,
                            value: rule.value,
                            valueType: rule.valueType,
                        } as OldComparison),
                    ],
                },
                false,
            ),
    );
}

/**
 * A rule that still reads `timeSinceChangedMs`, which is no longer added to
 * the states: one that couldn't be converted, or a JSONata rule.
 */
export function elapsedRulesDiffer(rules: any[] | undefined): boolean {
    return (rules ?? []).some(
        (rule) =>
            isStateRule(rule) &&
            (rule.logic === 'jsonata'
                ? String(rule.value).includes('timeSinceChangedMs')
                : rule.property === 'timeSinceChangedMs'),
    );
}

/** "is not" now also finds a `null` value, and a level of 0. */
export function nullRulesDiffer(root: ConditionGroup): boolean {
    return enabledLeaves(root).some(
        (leaf) =>
            leaf.condition !== 'jsonata' &&
            isRegistryCondition(leaf) &&
            // Labels have a notice of their own
            leaf.condition !== 'label' &&
            leaf.operator === 'is_not' &&
            isNullable(leaf.condition, leaf.property),
    );
}

/** "is not" and "does not include" now also find what has no label. */
export function labelRulesDiffer(rules: any[] | undefined): boolean {
    return (rules ?? []).some(
        (rule) =>
            rule.condition === 'label_registry' &&
            ['is_not', 'does_not_include'].includes(rule.logic),
    );
}

/** A blank entry matched every entity, and now matches none. */
export function hasBlankEntity(
    entities: Record<string, unknown> | undefined,
): boolean {
    return Object.values(entities ?? {}).some(
        (list) => Array.isArray(list) && list.some((entry) => !entry),
    );
}
