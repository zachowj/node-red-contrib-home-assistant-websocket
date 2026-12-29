import '../HaPropertyCombobox/HaPropertyCombobox.js';
import '../HaSelector/HaEntitySelector.js';
import '../NRSelect/NRSelect.js';
import '../NRTypedInput/NRTypedInput.js';

import {
    ComparatorType,
    type Constraint,
    PropertyType,
    TargetType,
    TypedInputTypes,
} from '@ha-websocket/migrations';
import { html } from 'lit';

import { defineElement } from '../../utils/define-element.js';
import { rowGridStyle } from '../../utils/row-grid.js';
import {
    comparatorItems,
    statePaths,
    thisEntityPrefixes,
    valueTypeFor,
    valueTypesFor,
} from '../../utils/state-comparisons.js';
import { t } from '../../utils/translate.js';
import {
    NREditableList,
    type RenderItem,
} from '../NREditableList/NREditableList.js';

const targetTypeItems = () => [
    {
        value: TargetType.ThisEntity,
        label: t('stateConstraintList.targetValue.thisEntity'),
    },
    {
        value: TargetType.EntityId,
        label: t('stateConstraintList.targetValue.entityId'),
    },
];
const propertyTypeItems = () =>
    Object.values(PropertyType).map((value) => ({
        value,
        label: t(`stateConstraintList.propertyType.${value}`),
    }));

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

/**
 * The conditions of trigger-state: an `ha-ws-editable-list` with a target, a
 * property, a comparator and a typed value per row. `value` is the conditions
 * as edited: the property of a current or previous state is left as it is,
 * for the node to fill in on save. The rest is the editable list's.
 *
 * Fires `change` `{value}` with the new array, on user input only.
 *
 * Tag: `<ha-ws-state-constraint-list>`
 */
export class HaStateConstraintList extends NREditableList<Constraint> {
    override createItem = (): Constraint => ({
        targetType: TargetType.ThisEntity,
        targetValue: '',
        propertyType: PropertyType.CurrentState,
        propertyValue: 'new_state.state',
        comparatorType: ComparatorType.Is,
        comparatorValueDatatype: TypedInputTypes.String,
        comparatorValue: '',
    });

    override renderItem: RenderItem<Constraint> = (
        constraint,
        index,
        update,
        serverId,
    ) => {
        const current = () => this.value[index] ?? constraint;
        const change = (changes: Partial<Constraint>) =>
            update({ ...current(), ...changes });
        const thisEntity = constraint.targetType === TargetType.ThisEntity;
        const stateProperty = constraint.propertyType in statePaths;
        // a stored previous state is still named where it isn't offered
        const offered = propertyTypeItems().filter(
            ({ value }) =>
                thisEntity ||
                value !== PropertyType.PreviousState ||
                constraint.propertyType === value,
        );

        return html`<div style=${rowGridStyle('140px')}>
            <ha-ws-select
                .label=${t('stateConstraintList.target')}
                .items=${targetTypeItems()}
                .value=${constraint.targetType}
                @value-changed=${(e: CustomEvent<{ value: TargetType }>) =>
                    update(withTargetType(current(), e.detail.value))}
            ></ha-ws-select>
            <ha-ws-entity-selector
                bare
                .label=${t('stateConstraintList.targetEntity')}
                .serverId=${serverId}
                .value=${constraint.targetValue}
                .disabled=${thisEntity}
                @value-changed=${(e: CustomEvent<{ value: string }>) =>
                    change({ targetValue: e.detail.value })}
            ></ha-ws-entity-selector>
            <ha-ws-select
                .label=${t('stateConstraintList.propertyTypeLabel')}
                .items=${offered}
                .value=${constraint.propertyType}
                @value-changed=${(e: CustomEvent<{ value: PropertyType }>) =>
                    update(withPropertyType(current(), e.detail.value))}
            ></ha-ws-select>
            <ha-ws-property-combobox
                bare
                .label=${t('common.property')}
                .serverId=${serverId}
                .prefixes=${thisEntity ? thisEntityPrefixes : undefined}
                .value=${stateProperty ? '' : constraint.propertyValue}
                .disabled=${stateProperty}
                @value-changed=${(e: CustomEvent<{ value: string }>) =>
                    change({ propertyValue: e.detail.value })}
            ></ha-ws-property-combobox>
            <ha-ws-select
                .label=${t('common.comparatorLabel')}
                .items=${comparatorItems()}
                .value=${constraint.comparatorType}
                @value-changed=${(e: CustomEvent<{ value: ComparatorType }>) =>
                    change({
                        comparatorType: e.detail.value,
                        comparatorValueDatatype: valueTypeFor(
                            e.detail.value,
                            current().comparatorValueDatatype,
                        ),
                    })}
            ></ha-ws-select>
            <ha-ws-typed-input
                .label=${t('common.value')}
                .types=${valueTypesFor(constraint.comparatorType)}
                .type=${constraint.comparatorValueDatatype}
                .value=${constraint.comparatorValue}
                @value-changed=${(
                    e: CustomEvent<{ type: TypedInputTypes; value: string }>,
                ) =>
                    change({
                        comparatorValueDatatype: e.detail.type,
                        comparatorValue: e.detail.value,
                    })}
            ></ha-ws-typed-input>
        </div>`;
    };
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-state-constraint-list': HaStateConstraintList;
    }
}

defineElement('ha-ws-state-constraint-list', HaStateConstraintList);
