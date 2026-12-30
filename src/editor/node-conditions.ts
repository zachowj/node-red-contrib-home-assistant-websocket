/**
 * What the editors of nodes with a condition tree share, and what those that
 * read one entity, the node entity, share on top.
 */
import {
    type ConditionType,
    CURRENT_STATE,
    type HaConditionsEditor,
    isValidConditions,
} from '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import type { HaEntitySelector } from '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';

import { hasConditions } from '../common/conditions/hasConditions';
import type { ConditionGroup } from '../common/conditions/types';
import { TypedInputTypes } from '../const';
import { element } from './element';
import { i18n } from './i18n';

/** For a node's `outputLabels`: a node with conditions has two outputs. */
export function conditionsOutputLabels(
    this: { outputs?: number },
    index: number,
): string | undefined {
    if (this.outputs !== 2) return undefined;
    return i18n(
        index === 0
            ? 'home-assistant.conditions.pass'
            : 'home-assistant.conditions.fail',
    );
}

/** The `conditions` entry of a node's `defaults`. */
export const conditionsDefault = (
    conditionTypes: () => HaConditionsEditor['conditionTypes'],
) => ({
    value: { condition: 'and', conditions: [] } as ConditionGroup,
    // Nodes from before they had conditions have none until they are migrated
    validate: (value: unknown) =>
        !value || isValidConditions(value as ConditionGroup, conditionTypes()),
});

/**
 * Reads a node's conditions editor in `oneditsave`, and sets the output count
 * to match.
 */
export function saveConditions(editorId: string): ConditionGroup {
    const conditions = element<HaConditionsEditor>(editorId)
        .value as ConditionGroup;
    element<HTMLInputElement>('node-input-outputs').value = hasConditions(
        conditions,
    )
        ? '2'
        : '1';
    return conditions;
}

/**
 * A property of the state of the entity whose change is being tested, in one of
 * the states the node offers. With one there is no control, only the stored
 * value.
 */
export const triggeringEntityType = (
    states: ('new' | 'old')[] = [CURRENT_STATE],
): ConditionType => ({
    value: 'trigger_entity',
    label: i18n('home-assistant.conditions.triggering_entity'),
    fields: [
        {
            type: 'select',
            key: 'state',
            label: i18n('home-assistant.common.state'),
            options: states.map((value) => ({
                value,
                label: i18n(`home-assistant.conditions.state_option.${value}`),
            })),
        },
        {
            type: 'property',
            label: i18n('editor-components.common.property'),
            default: 'state',
        },
        { type: 'comparison', cast: true },
    ],
});

/**
 * A property of the node entity's current state. It is stored as the events:
 * state node's triggering entity, so one can be pasted into the other.
 */
const nodeEntityType = (): ConditionType => ({
    value: 'trigger_entity',
    label: i18n('home-assistant.conditions.node_entity'),
    fields: [
        // One option, so there is no control: only the stored state
        {
            type: 'select',
            key: 'state',
            label: '',
            options: [{ value: CURRENT_STATE, label: '' }],
        },
        {
            type: 'property',
            label: i18n('editor-components.common.property'),
            default: 'state',
        },
        { type: 'comparison', cast: true },
    ],
});

/** A node with an input message gives its own `context` type. */
export const nodeEntityConditionTypes = (
    context: string | ConditionType = 'context',
) => [nodeEntityType(), 'entity', context, 'jsonata'];

/** No `msg`: a node that has an input message adds it. */
export const NODE_ENTITY_VALUE_TYPES = [
    TypedInputTypes.String,
    TypedInputTypes.Number,
    TypedInputTypes.Boolean,
    TypedInputTypes.JSONata,
    TypedInputTypes.Flow,
    TypedInputTypes.Global,
    // Here a path into the node entity's state
    { value: TypedInputTypes.Entity, label: 'entity.' },
];

/**
 * Fills a node's conditions editor in `oneditprepare`, keeping its property
 * suggestions on the entity in `picker`.
 */
export function initNodeEntityConditions(
    editor: HaConditionsEditor,
    picker: HaEntitySelector,
    {
        conditions,
        conditionTypes = nodeEntityConditionTypes(),
        valueTypes = NODE_ENTITY_VALUE_TYPES,
    }: {
        conditions: ConditionGroup;
        conditionTypes?: HaConditionsEditor['conditionTypes'];
        valueTypes?: HaConditionsEditor['valueTypes'];
    },
): void {
    editor.conditionTypes = conditionTypes;
    editor.valueTypes = valueTypes;
    editor.conditions = conditions;
    const follow = () => {
        editor.nodeEntityId = String(picker.value ?? '');
    };
    picker.addEventListener('value-changed', follow);
    follow();
}
