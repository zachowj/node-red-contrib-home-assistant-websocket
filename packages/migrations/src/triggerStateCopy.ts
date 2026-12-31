/**
 * Rebuilds a trigger: state node as an events: state node, and says what
 * doesn't carry over.
 */
import {
    casts,
    comparisonToCondition,
    negatedComparators,
} from './common/conditions/ifStateToConditions';
import type {
    Condition,
    ConditionGroup,
    TriggerEntityCondition,
} from './common/conditions/types';
import { ComparatorType, NodeType } from './const';
import { getCurrentVersion } from './migrate';
import type { Constraint } from './nodes/trigger-state';

export interface TriggerStateSettings {
    name: string;
    server: string;
    exposeAsEntityConfig: string;
    entities: unknown;
    constraints: Constraint[];
    customOutputs: unknown[];
    outputInitially: boolean;
    stateType: string;
    enableInput: boolean;
    debugEnabled: boolean;
}

export type CopyLoss =
    | {
          key:
              | 'customOutputs'
              | 'input'
              | 'debug'
              | 'failedComparators'
              | 'missingProperty'
              | 'missingEntity'
              | 'eventData'
              | 'removedEntity';
      }
    /**
     * A constraint, counted from 1, that no condition can test, or whose
     * condition may compare differently
     */
    | { key: 'constraint' | 'lookedUp'; row: number };

const ordering: string[] = [
    ComparatorType.IsGreaterThan,
    ComparatorType.IsGreaterThanOrEqual,
    ComparatorType.IsLessThan,
    ComparatorType.IsLessThanOrEqual,
    // stored by very old flows
    'greater_than',
    'less_than',
    '>',
    '>=',
    '<',
    '<=',
];
const equality: string[] = [ComparatorType.Is, ComparatorType.IsNot];
const lists: string[] = [
    ComparatorType.Includes,
    ComparatorType.DoesNotInclude,
];
// The Home Assistant boolean type only says whether a value is one
const booleanComparators = [...equality, ...lists];
const comparators: string[] = [
    ...ordering,
    ...booleanComparators,
    ComparatorType.Contains,
    ComparatorType.StartsWith,
    ComparatorType.JSONata,
];

// Value types whose value is only known once the node runs
const lookedUp = ['msg', 'flow', 'global', 'jsonata', 'entity', 'prevEntity'];

/** Whether a looked-up number or text could now pass where it didn't. */
function mayCompareDifferently(
    { comparatorType, comparatorValueDatatype }: Constraint,
    stateType: string,
): boolean {
    const datatype: string = comparatorValueDatatype;
    if (!lookedUp.includes(datatype)) return false;
    if (ordering.includes(comparatorType)) return stateType !== 'num';
    // an entity's state is text on both sides
    return (
        equality.includes(comparatorType) &&
        !['entity', 'prevEntity'].includes(datatype)
    );
}

/** Where a constraint reads its value, if a condition can read it too. */
function subjectOf({
    targetType,
    propertyType,
    propertyValue,
}: Constraint):
    | { state: 'new' | 'old'; property: string }
    | { property: string }
    | undefined {
    const [, state, property] =
        /^(new|old)_state\.(.+)$/.exec(propertyValue) ?? [];

    if (targetType === 'this_entity') {
        if (state) return { state: state as 'new' | 'old', property };
        // the only other part of the event that an entity has too
        return propertyValue === 'entity_id'
            ? { state: 'new', property: propertyValue }
            : undefined;
    }

    // Another entity has no previous state, and only its current state is
    // wrapped in an event
    if (propertyType === 'current_state') {
        return state === 'new' ? { property } : undefined;
    }
    if (propertyType === 'previous_state' || state) return undefined;
    // an entity has no event around it
    return { property: propertyValue };
}

/**
 * The value and value type a condition takes to compare as trigger: state did,
 * or whether the comparison always or never passed, where no condition can say
 * it.
 */
function valueOf({
    comparatorType,
    comparatorValue,
    comparatorValueDatatype,
}: Constraint): { value: string; valueType: string } | 'always' | 'never' {
    const value = comparatorValue;
    let valueType: string = comparatorValueDatatype;

    // was compared as the text typed
    if (valueType === 'env') valueType = 'str';
    if (valueType === 'num') {
        // a list was one of texts
        if (lists.includes(comparatorType)) valueType = 'str';
        else {
            const number = parseFloat(value);
            return Number.isFinite(number)
                ? { value: String(number), valueType }
                : 'never';
        }
    }
    // an empty pattern matches everything
    if (valueType === 're' && !value) {
        return comparatorType === ComparatorType.IsNot ? 'never' : 'always';
    }

    return { value, valueType };
}

/** `'always'` is a constraint that needs no condition. */
function toCondition(
    constraint: Constraint,
    stateType: string,
): Condition | 'always' | undefined {
    const {
        comparatorType,
        comparatorValue,
        comparatorValueDatatype,
        targetValue,
    } = constraint;
    // reads no property
    if (comparatorType === ComparatorType.JSONata) {
        return comparatorValue
            ? { condition: 'jsonata', expression: comparatorValue }
            : 'always';
    }

    const subject = subjectOf(constraint);
    if (!subject || !comparators.includes(comparatorType)) return;
    if (
        (comparatorValueDatatype as string) === 'habool' &&
        !booleanComparators.includes(comparatorType)
    ) {
        return;
    }
    const compared = valueOf(constraint);
    if (compared === 'always') return compared;
    if (compared === 'never') return;

    // State Type only ever cast the triggering entity's state
    const cast =
        'state' in subject && subject.property === 'state'
            ? casts[stateType]
            : undefined;
    const condition = comparisonToCondition({
        property: subject.property,
        operator: comparatorType,
        ...compared,
        cast,
    });
    const retarget = (leaf: Condition): Condition => {
        if (leaf.condition === 'not') {
            return { ...leaf, conditions: leaf.conditions.map(retarget) };
        }
        // the only other condition a comparison makes
        const comparison = leaf as TriggerEntityCondition;
        if ('state' in subject) {
            return { ...comparison, state: subject.state };
        }
        const { property, operator, values } = comparison;
        return {
            condition: 'entity',
            entity: targetValue,
            property,
            operator,
            values,
        };
    };

    return retarget(condition);
}

const outputProperty = (
    property: string,
    value: string,
    valueType: string,
) => ({ property, propertyType: 'msg', value, valueType });

// trigger: state put the whole event message in `msg.data`
const eventMessage =
    '{"event_type": "state_changed", "entity_id": $outputData("triggerId"), "event": $outputData("eventData")}';

export function copyAsEventsState(settings: TriggerStateSettings) {
    const losses: CopyLoss[] = [];
    const { constraints } = settings;

    if (settings.customOutputs.length) losses.push({ key: 'customOutputs' });
    if (settings.enableInput) losses.push({ key: 'input' });
    if (settings.debugEnabled) losses.push({ key: 'debug' });
    if (constraints.length) losses.push({ key: 'failedComparators' });

    const conditions: Condition[] = [];
    const differing: CopyLoss[] = [];
    let missingProperty = false;
    let missingEntity = false;
    constraints.forEach((constraint, index) => {
        const row = index + 1;
        const condition = toCondition(constraint, settings.stateType);
        if (condition === 'always') return;
        if (!condition) {
            losses.push({ key: 'constraint', row });
            return;
        }
        conditions.push(condition);
        if (condition.condition === 'jsonata') return;

        if (mayCompareDifferently(constraint, settings.stateType)) {
            differing.push({ key: 'lookedUp', row });
        }
        missingEntity ||= constraint.targetType !== 'this_entity';
        // Every entity has an id and a current state; the rest can be missing
        missingProperty ||=
            negatedComparators.includes(constraint.comparatorType) &&
            (constraint.comparatorValueDatatype as string) !== 're' &&
            !['new_state.state', 'entity_id'].includes(
                constraint.propertyValue,
            );
    });
    losses.push(...differing);
    if (missingProperty) losses.push({ key: 'missingProperty' });
    if (missingEntity) losses.push({ key: 'missingEntity' });
    losses.push({ key: 'eventData' }, { key: 'removedEntity' });

    const root: ConditionGroup = { condition: 'and', conditions };

    return {
        node: {
            type: NodeType.EventsState,
            version: getCurrentVersion(NodeType.EventsState),
            name: settings.name,
            server: settings.server,
            outputs: conditions.length ? 2 : 1,
            exposeAsEntityConfig: settings.exposeAsEntityConfig,
            entities: settings.entities,
            outputInitially: settings.outputInitially,
            conditions: root,
            outputOnlyOnStateChange: false,
            for: '0',
            forType: 'num',
            forUnits: 'minutes',
            ignorePrevStateNull: false,
            ignorePrevStateUnknown: false,
            ignorePrevStateUnavailable: false,
            ignoreCurrentStateUnknown: false,
            ignoreCurrentStateUnavailable: false,
            outputProperties: [
                outputProperty('payload', 'str', 'entityState'),
                outputProperty('topic', '', 'triggerId'),
                outputProperty('data', eventMessage, 'jsonata'),
            ],
        },
        losses,
    };
}
