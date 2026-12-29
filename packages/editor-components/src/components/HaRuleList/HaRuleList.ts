import '../HaPropertyCombobox/HaPropertyCombobox.js';
import '../NRSelect/NRSelect.js';
import '../NRTypedInput/NRTypedInput.js';

import {
    comparatorGroup,
    ComparatorType,
    PropertySelectorType,
    type Rule,
    TypedInputTypes,
} from '@ha-websocket/migrations';
import { html } from 'lit';

import { defineElement } from '../../utils/define-element.js';
import { rowGridStyle } from '../../utils/row-grid.js';
import { t } from '../../utils/translate.js';
import {
    type AddButton,
    NREditableList,
    type RenderItem,
} from '../NREditableList/NREditableList.js';

const comparator = (name: string) => t(`common.comparator.${name}`);

const entityOperators = (): [ComparatorType, string][] => [
    [ComparatorType.Is, '=='],
    [ComparatorType.IsNot, '!='],
    [ComparatorType.IsLessThan, '<'],
    [ComparatorType.IsLessThanOrEqual, '<='],
    [ComparatorType.IsGreaterThan, '>'],
    [ComparatorType.IsGreaterThanOrEqual, '>='],
    [ComparatorType.Includes, comparator('in')],
    [ComparatorType.DoesNotInclude, comparator('not_in')],
    [ComparatorType.StartsWith, comparator('starts_with')],
    [ComparatorType.InGroup, t('ruleList.operator.inGroup')],
    [ComparatorType.JSONata, t('common.jsonata')],
];
const registryOperators = (): [ComparatorType, string][] => [
    [ComparatorType.Is, '=='],
    [ComparatorType.IsNot, '!='],
    [ComparatorType.Contains, comparator('contains')],
    [ComparatorType.DoesNotContain, t('ruleList.operator.doesNotContain')],
    [ComparatorType.Includes, comparator('in')],
    [ComparatorType.DoesNotInclude, comparator('not_in')],
    [ComparatorType.StartsWith, comparator('starts_with')],
    [ComparatorType.IsNull, t('ruleList.operator.isNull')],
    [ComparatorType.IsNotNull, t('ruleList.operator.isNotNull')],
];

/**
 * The properties of each kind of rule, in the order of the add buttons. A
 * registry has a fixed set; an entity takes any property path.
 */
const properties: Record<PropertySelectorType, string[] | undefined> = {
    [PropertySelectorType.State]: undefined,
    [PropertySelectorType.Device]: [
        'hw_version',
        'id',
        'manufacturer',
        'model',
        'model_id',
        'name',
        'name_by_user',
        'serial_number',
        'sw_version',
    ],
    [PropertySelectorType.Area]: ['aliases', 'area_id', 'name'],
    [PropertySelectorType.Floor]: ['aliases', 'floor_id', 'level', 'name'],
    [PropertySelectorType.Label]: ['description', 'label_id', 'name'],
};

const otherTypes = [
    TypedInputTypes.JSONata,
    TypedInputTypes.Message,
    TypedInputTypes.Flow,
    TypedInputTypes.Global,
    { value: TypedInputTypes.Entity, label: 'entity.' },
];
function typesFor(rule: Rule) {
    if (rule.condition && rule.condition !== PropertySelectorType.State)
        return [TypedInputTypes.String, ...otherTypes];
    const group = comparatorGroup(rule.logic);
    if (group === 'jsonata') return [TypedInputTypes.JSONata];
    if (group === 'ordered') return [TypedInputTypes.Number, ...otherTypes];
    if (
        group === 'list' ||
        rule.logic === ComparatorType.StartsWith ||
        rule.logic === ComparatorType.InGroup
    )
        return [TypedInputTypes.String, ...otherTypes];
    return [
        TypedInputTypes.String,
        TypedInputTypes.Number,
        TypedInputTypes.Boolean,
        TypedInputTypes.Regex,
        ...otherTypes,
    ];
}

const typeValues = (rule: Rule): string[] =>
    typesFor(rule).map((type) =>
        typeof type === 'string' ? type : type.value,
    );

/**
 * The rule after an operator change. Its value type moves to one the operator
 * offers only if it was offered before: a stored type the list doesn't offer
 * is left for the user to replace.
 */
function withOperator(rule: Rule, logic: string): Rule {
    const next = { ...rule, logic };
    const types = typeValues(next);
    if (
        typeValues(rule).includes(rule.valueType) &&
        !types.includes(next.valueType)
    )
        next.valueType = types[0];
    if (logic === ComparatorType.JSONata) next.property = '';
    return next;
}

/**
 * The rules of get-entities: an `ha-ws-editable-list` with a property, an
 * operator and a typed value per row, and an add button for each kind of rule.
 * `value` is the rules as edited. The rest is the editable list's.
 *
 * Fires `change` `{value}` with the new array, on user input only.
 *
 * Tag: `<ha-ws-rule-list>`
 */
export class HaRuleList extends NREditableList<Rule> {
    override addButtons: AddButton<Rule>[] = Object.entries(properties).map(
        ([condition, names]) => ({
            label: t(`ruleList.addRule.${condition}`),
            createItem: () => ({
                condition: condition as PropertySelectorType,
                property: names?.[0] ?? '',
                logic: ComparatorType.Is,
                value: '',
                valueType: TypedInputTypes.String,
            }),
        }),
    );

    override renderItem: RenderItem<Rule> = (rule, index, update, serverId) => {
        const condition = rule.condition ?? PropertySelectorType.State;
        const label = t(`ruleList.property.${condition}`);
        const isEntity = condition === PropertySelectorType.State;
        // a stored condition of no known kind is edited like a registry's
        const names = isEntity ? undefined : (properties[condition] ?? []);
        const operators = isEntity ? entityOperators() : registryOperators();
        const current = () => this.value[index] ?? rule;
        const updateProperty = (value: string) => {
            const item = current();
            if (item.logic !== ComparatorType.JSONata)
                update({ ...item, property: value });
        };

        return html`<div style=${rowGridStyle('150px')}>
            <span>${label}</span>
            ${
                names
                    ? html`<ha-ws-select
                          .label=${label}
                          .items=${names.map((value) => ({ value, label: value }))}
                          .value=${rule.property}
                          @value-changed=${(
                              e: CustomEvent<{ value: string }>,
                          ) => updateProperty(e.detail.value)}
                      ></ha-ws-select>`
                    : html`<ha-ws-property-combobox
                          bare
                          .label=${label}
                          .serverId=${serverId}
                          .value=${rule.property}
                          .disabled=${rule.logic === ComparatorType.JSONata}
                          @value-changed=${(
                              e: CustomEvent<{ value: string }>,
                          ) => updateProperty(e.detail.value)}
                      ></ha-ws-property-combobox>`
            }
            <ha-ws-select
                .label=${t('common.operator')}
                .items=${operators.map(([value, text]) => ({ value, label: text }))}
                .value=${rule.logic}
                @value-changed=${(e: CustomEvent<{ value: string }>) =>
                    update(withOperator(current(), e.detail.value))}
            ></ha-ws-select>
            <ha-ws-typed-input
                .label=${t('common.value')}
                .types=${typesFor(rule)}
                .type=${rule.valueType}
                .value=${rule.value}
                @value-changed=${(
                    e: CustomEvent<{ type: string; value: string }>,
                ) =>
                    update({
                        ...current(),
                        value: e.detail.value,
                        valueType: e.detail.type,
                    })}
            ></ha-ws-typed-input>
        </div>`;
    };
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-rule-list': HaRuleList;
    }
}

defineElement('ha-ws-rule-list', HaRuleList);
