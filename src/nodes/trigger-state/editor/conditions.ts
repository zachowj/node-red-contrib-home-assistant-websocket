import '@ha-websocket/editor-components/components/HaPropertyCombobox/HaPropertyCombobox';
import '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';
import '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import '@ha-websocket/editor-components/components/NRSelect/NRSelect';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import { html } from '@ha-websocket/editor-components/template';

import { ComparatorType, TypedInputTypes } from '../../../const';
import { i18n } from '../../../editor/i18n';
import { Constraint, PropertyType, TargetType } from '../const';

const targetTypes = [
    [TargetType.ThisEntity, 'target_value_option.this_entity'],
    [TargetType.EntityId, 'target_value_option.entity_id'],
];
const propertyTypes = [
    [PropertyType.CurrentState, 'target_type_option.current_state'],
    [PropertyType.PreviousState, 'target_type_option.previous_state'],
    [PropertyType.Property, 'target_type_option.property'],
];
const comparators = [
    [ComparatorType.Is, 'comparator_option.is'],
    [ComparatorType.IsNot, 'comparator_option.is_not'],
    [ComparatorType.IsGreaterThan, 'comparator_option.greater_than'],
    [
        ComparatorType.IsGreaterThanOrEqual,
        'comparator_option.greater_than_or_equal_to',
    ],
    [ComparatorType.IsLessThan, 'comparator_option.less_than'],
    [
        ComparatorType.IsLessThanOrEqual,
        'comparator_option.less_than_or_equal_to',
    ],
    [ComparatorType.Includes, 'comparator_option.includes'],
    [ComparatorType.DoesNotInclude, 'comparator_option.does_not_include'],
];

const valueTypes = [
    TypedInputTypes.String,
    TypedInputTypes.Number,
    TypedInputTypes.Boolean,
    TypedInputTypes.Regex,
    TypedInputTypes.JSONata,
    { value: TypedInputTypes.Entity, label: 'entity.' },
    { value: TypedInputTypes.PrevEntity, label: 'prev entity.' },
    {
        value: 'habool',
        label: 'Home Assistant State Boolean',
        hasValue: false,
    },
];

const statePaths: Partial<Record<PropertyType, string>> = {
    [PropertyType.CurrentState]: 'new_state.state',
    [PropertyType.PreviousState]: 'old_state.state',
};
const thisEntityPrefixes = ['new_state.', 'old_state.'];

const items = (options: string[][]) =>
    options.map(([value, key]) => ({
        value,
        label: i18n(`trigger-state.label.${key}`),
    }));

function newConstraint(): Constraint {
    return {
        targetType: TargetType.ThisEntity,
        targetValue: '',
        propertyType: PropertyType.CurrentState,
        propertyValue: 'new_state.state',
        comparatorType: ComparatorType.Is,
        comparatorValueDatatype: TypedInputTypes.String,
        comparatorValue: '',
    };
}

/**
 * The condition after the user picks another target type. This Entity takes no
 * target, and is the only one with a previous state.
 */
function withTargetType(
    constraint: Constraint,
    targetType: TargetType,
): Constraint {
    const next = { ...constraint, targetType };
    if (targetType === TargetType.ThisEntity) {
        next.targetValue = '';
    } else if (next.propertyType === PropertyType.PreviousState) {
        next.propertyType = PropertyType.CurrentState;
        next.propertyValue = '';
    }
    return next;
}

function withPropertyType(
    constraint: Constraint,
    propertyType: PropertyType,
): Constraint {
    const next = { ...constraint, propertyType };
    // a state's path is not a property the user chose
    if (propertyType in statePaths || constraint.propertyType in statePaths) {
        next.propertyValue = '';
    }
    return next;
}

export function setupConditions(
    list: NREditableList<Constraint>,
    constraints: Constraint[],
    server: () => string,
) {
    list.label = i18n('trigger-state.label.conditions');
    list.createItem = newConstraint;
    list.renderItem = (constraint, index, update) => {
        const current = () => list.value[index] ?? constraint;
        const change = (changes: Partial<Constraint>) =>
            update({ ...current(), ...changes });
        const thisEntity = constraint.targetType === TargetType.ThisEntity;
        const stateProperty = constraint.propertyType in statePaths;
        // a stored previous state is still named where it isn't offered
        const offered = propertyTypes.filter(
            ([type]) =>
                thisEntity ||
                type !== PropertyType.PreviousState ||
                constraint.propertyType === type,
        );

        return html`<div
            style="display:grid;grid-template-columns:140px minmax(0,1fr);gap:5px;width:100%;align-items:center"
        >
            <ha-ws-select
                .label=${i18n('trigger-state.label.target')}
                .items=${items(targetTypes)}
                .value=${constraint.targetType}
                @value-changed=${(e: CustomEvent<{ value: TargetType }>) => update(withTargetType(current(), e.detail.value))}
            ></ha-ws-select>
            <ha-ws-entity-selector
                bare
                .label=${i18n('trigger-state.label.target_entity')}
                .serverId=${server()}
                .value=${constraint.targetValue}
                .disabled=${thisEntity}
                @value-changed=${(e: CustomEvent<{ value: string }>) => change({ targetValue: e.detail.value })}
            ></ha-ws-entity-selector>
            <ha-ws-select
                .label=${i18n('trigger-state.label.property_type')}
                .items=${items(offered)}
                .value=${constraint.propertyType}
                @value-changed=${(e: CustomEvent<{ value: PropertyType }>) => update(withPropertyType(current(), e.detail.value))}
            ></ha-ws-select>
            <ha-ws-property-combobox
                bare
                .label=${i18n('trigger-state.label.property')}
                .serverId=${server()}
                .prefixes=${thisEntity ? thisEntityPrefixes : undefined}
                .value=${stateProperty ? '' : constraint.propertyValue}
                .disabled=${stateProperty}
                @value-changed=${(e: CustomEvent<{ value: string }>) => change({ propertyValue: e.detail.value })}
            ></ha-ws-property-combobox>
            <ha-ws-select
                .label=${i18n('trigger-state.label.comparator')}
                .items=${items(comparators)}
                .value=${constraint.comparatorType}
                @value-changed=${(e: CustomEvent<{ value: ComparatorType }>) => change({ comparatorType: e.detail.value })}
            ></ha-ws-select>
            <ha-ws-typed-input
                .label=${i18n('trigger-state.label.value')}
                .types=${valueTypes}
                .type=${constraint.comparatorValueDatatype}
                .value=${constraint.comparatorValue}
                @value-changed=${(e: CustomEvent<{ type: TypedInputTypes; value: string }>) => change({ comparatorValueDatatype: e.detail.type, comparatorValue: e.detail.value })}
            ></ha-ws-typed-input>
        </div>`;
    };
    list.value = constraints.map((constraint) => ({ ...constraint }));
}

/** The conditions to store: a state's property path is the state's own. */
export function getConditions(list: NREditableList<Constraint>): Constraint[] {
    return list.value.map((constraint) => ({
        ...constraint,
        propertyValue:
            statePaths[constraint.propertyType] ?? constraint.propertyValue,
    }));
}
