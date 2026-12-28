import '@ha-websocket/editor-components/components/HaPropertyCombobox/HaPropertyCombobox';
import '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import '@ha-websocket/editor-components/components/NRSelect/NRSelect';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import { html } from '@ha-websocket/editor-components/template';

import { PropertySelectorType } from '../../../common/const';
import { ComparatorType, TypedInputTypes } from '../../../const';
import { i18n } from '../../../editor/i18n';
import { Rule } from '../types';

type Operators = [ComparatorType, string][];

const comparator = (name: string) =>
    i18n(`editor-components.common.comparator.${name}`);
const inList = comparator('in');
const notInList = comparator('not_in');
const startsWith = comparator('starts_with');

const entityOperators: Operators = [
    [ComparatorType.Is, '=='],
    [ComparatorType.IsNot, '!='],
    [ComparatorType.IsLessThan, '<'],
    [ComparatorType.IsLessThanOrEqual, '<='],
    [ComparatorType.IsGreaterThan, '>'],
    [ComparatorType.IsGreaterThanOrEqual, '>='],
    [ComparatorType.Includes, inList],
    [ComparatorType.DoesNotInclude, notInList],
    [ComparatorType.StartsWith, startsWith],
    [ComparatorType.InGroup, i18n('ha-get-entities.label.operator.in_group')],
    [ComparatorType.JSONata, i18n('editor-components.common.jsonata')],
];
const registryOperators: Operators = [
    [ComparatorType.Is, '=='],
    [ComparatorType.IsNot, '!='],
    [ComparatorType.Contains, comparator('contains')],
    [
        ComparatorType.DoesNotContain,
        i18n('ha-get-entities.label.operator.does_not_contain'),
    ],
    [ComparatorType.Includes, inList],
    [ComparatorType.DoesNotInclude, notInList],
    [ComparatorType.StartsWith, startsWith],
    [ComparatorType.IsNull, i18n('ha-get-entities.label.operator.is_null')],
    [
        ComparatorType.IsNotNull,
        i18n('ha-get-entities.label.operator.is_not_null'),
    ],
];

/**
 * What each kind of rule offers. A registry has a fixed set of `properties`;
 * an entity takes any property path.
 */
const conditions: Record<
    PropertySelectorType,
    { operators: Operators; properties?: string[] }
> = {
    [PropertySelectorType.State]: { operators: entityOperators },
    [PropertySelectorType.Device]: {
        operators: registryOperators,
        properties: [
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
    },
    [PropertySelectorType.Area]: {
        operators: registryOperators,
        properties: ['aliases', 'area_id', 'name'],
    },
    [PropertySelectorType.Floor]: {
        operators: registryOperators,
        properties: ['aliases', 'floor_id', 'level', 'name'],
    },
    [PropertySelectorType.Label]: {
        operators: registryOperators,
        properties: ['description', 'label_id', 'name'],
    },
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
    switch (rule.logic) {
        case ComparatorType.JSONata:
            return [TypedInputTypes.JSONata];
        case ComparatorType.IsLessThan:
        case ComparatorType.IsLessThanOrEqual:
        case ComparatorType.IsGreaterThan:
        case ComparatorType.IsGreaterThanOrEqual:
            return [TypedInputTypes.Number, ...otherTypes];
        case ComparatorType.Includes:
        case ComparatorType.DoesNotInclude:
        case ComparatorType.StartsWith:
        case ComparatorType.InGroup:
            return [TypedInputTypes.String, ...otherTypes];
        default:
            return [
                TypedInputTypes.String,
                TypedInputTypes.Number,
                TypedInputTypes.Boolean,
                TypedInputTypes.Regex,
                ...otherTypes,
            ];
    }
}

const typeValues = (rule: Rule): string[] =>
    typesFor(rule).map((type) =>
        typeof type === 'string' ? type : type.value,
    );

/**
 * The rule after an operator change. Its value type moves to one the operator
 * offers only if it was offered before: a stored type the editor doesn't offer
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

export function setupRules(
    list: NREditableList<Rule>,
    rules: Rule[],
    server: () => string,
) {
    list.addButtons = Object.entries(conditions).map(
        ([condition, { properties }]) => ({
            label: i18n(`ha-get-entities.label.add_rule.${condition}`),
            createItem: () => ({
                condition: condition as PropertySelectorType,
                property: properties?.[0] ?? '',
                logic: ComparatorType.Is,
                value: '',
                valueType: TypedInputTypes.String,
            }),
        }),
    );
    list.renderItem = (rule, index, update) => {
        const condition = rule.condition ?? PropertySelectorType.State;
        const label = i18n(`ha-get-entities.label.property.${condition}`);
        // a stored condition of no known kind is edited like a registry's
        const { operators, properties } = conditions[condition] ?? {
            operators: registryOperators,
            properties: [],
        };
        const current = () => list.value[index] ?? rule;
        const updateProperty = (value: string) => {
            const item = current();
            if (item.logic !== ComparatorType.JSONata)
                update({ ...item, property: value });
        };
        return html`<div
            style="display:grid;grid-template-columns:120px minmax(0,1fr);gap:5px;width:100%;align-items:center"
        >
            <span>${label}</span>
            ${
                properties
                    ? html`<ha-ws-select
                          .label=${label}
                          .items=${properties.map((value) => ({ value, label: value }))}
                          .value=${rule.property}
                          @value-changed=${(e: CustomEvent<{ value: string }>) => updateProperty(e.detail.value)}
                      ></ha-ws-select>`
                    : html`<ha-ws-property-combobox
                          bare
                          .label=${label}
                          .serverId=${server()}
                          .value=${rule.property}
                          .disabled=${rule.logic === ComparatorType.JSONata}
                          @value-changed=${(e: CustomEvent<{ value: string }>) => updateProperty(e.detail.value)}
                      ></ha-ws-property-combobox>`
            }
            <ha-ws-select
                .label=${i18n('editor-components.common.operator')}
                .items=${operators.map(([value, text]) => ({ value, label: text }))}
                .value=${rule.logic}
                @value-changed=${(e: CustomEvent<{ value: string }>) => update(withOperator(current(), e.detail.value))}
            ></ha-ws-select>
            <ha-ws-typed-input
                .label=${i18n('editor-components.common.value')}
                .types=${typesFor(rule)}
                .type=${rule.valueType}
                .value=${rule.value}
                @value-changed=${(e: CustomEvent<{ type: string; value: string }>) => update({ ...current(), value: e.detail.value, valueType: e.detail.type })}
            ></ha-ws-typed-input>
        </div>`;
    };
    list.value = rules.map((rule) => ({ ...rule }));
}
