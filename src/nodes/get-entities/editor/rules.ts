import '@ha-websocket/editor-components/components/HaPropertyCombobox/HaPropertyCombobox';
import '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import { html } from '@ha-websocket/editor-components/template';

import { PropertySelectorType } from '../../../common/const';
import { ComparatorType, TypedInputTypes } from '../../../const';
import { i18n } from '../../../editor/i18n';
import { Rule } from '../types';

const entityOperators = [
    ['is', '=='],
    ['is_not', '!='],
    ['lt', '<'],
    ['lte', '<='],
    ['gt', '>'],
    ['gte', '>='],
    ['includes', 'in'],
    ['does_not_include', 'not in'],
    ['starts_with', 'starts with'],
    ['in_group', 'in group'],
    ['jsonata', 'JSONata'],
];
const registryOperators = [
    ['is', '=='],
    ['is_not', '!='],
    ['cont', 'contains'],
    ['does_not_cont', 'does not contain'],
    ['includes', 'in'],
    ['does_not_include', 'not in'],
    ['starts_with', 'starts with'],
    ['is_null', 'is null'],
    ['is_not_null', 'is not null'],
];
const properties: Record<string, string[]> = {
    floor_registry: ['aliases', 'floor_id', 'level', 'name'],
    area_registry: ['aliases', 'area_id', 'name'],
    device_registry: [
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
    label_registry: ['description', 'label_id', 'name'],
};
// Node-RED's styles don't reach into the list
const selectStyle =
    'box-sizing:border-box;width:100%;height:34px;margin:0;padding:4px 6px;' +
    'border:1px solid var(--red-ui-form-input-border-color,#ccc);border-radius:4px;' +
    'background:var(--red-ui-form-input-background,#fff);color:inherit;font:inherit';
const entityType = { value: 'entity', label: 'entity.' };
const otherTypes = [
    TypedInputTypes.JSONata,
    TypedInputTypes.Message,
    TypedInputTypes.Flow,
    TypedInputTypes.Global,
    entityType,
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

export function setupRules(
    list: NREditableList<Rule>,
    rules: Rule[],
    server: () => string,
) {
    const conditions = [
        PropertySelectorType.State,
        PropertySelectorType.Device,
        PropertySelectorType.Area,
        PropertySelectorType.Floor,
        PropertySelectorType.Label,
    ];
    list.addButtons = conditions.map((condition) => ({
        label: i18n(`ha-get-entities.label.add_rule.${condition}`),
        createItem: () => ({
            condition,
            property:
                condition === PropertySelectorType.State
                    ? ''
                    : properties[condition][0],
            logic: 'is',
            value: '',
            valueType: 'str',
        }),
    }));
    list.renderItem = (rule, index, update) => {
        const condition = rule.condition ?? PropertySelectorType.State;
        const isEntity = condition === PropertySelectorType.State;
        const label = i18n(`ha-get-entities.label.property.${condition}`);
        const operators = isEntity ? entityOperators : registryOperators;
        const choices = properties[condition] ?? [];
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
                isEntity
                    ? html`<ha-ws-property-combobox
                          bare
                          .label=${label}
                          .serverId=${server()}
                          .value=${rule.property}
                          .disabled=${rule.logic === ComparatorType.JSONata}
                          @value-changed=${(e: CustomEvent<{ value: string }>) => updateProperty(e.detail.value)}
                      ></ha-ws-property-combobox>`
                    : html`<select
                          style=${selectStyle}
                          aria-label=${label}
                          .value=${rule.property}
                          @change=${(e: Event) => updateProperty((e.target as HTMLSelectElement).value)}
                      >
                          ${!choices.includes(rule.property) ? html`<option value=${rule.property}>${rule.property}</option>` : ''}${choices.map((choice) => html`<option value=${choice} ?selected=${choice === rule.property}>${choice}</option>`)}
                      </select>`
            }
            <select
                style=${selectStyle}
                aria-label=${i18n('ha-get-entities.label.operator')}
                .value=${rule.logic}
                @change=${(e: Event) => {
                    const logic = (e.target as HTMLSelectElement).value;
                    const next = { ...current(), logic };
                    const types = typesFor(next);
                    if (
                        !types.some(
                            (type) =>
                                (typeof type === 'string'
                                    ? type
                                    : type.value) === next.valueType,
                        )
                    ) {
                        const first = types[0];
                        next.valueType =
                            typeof first === 'string' ? first : first.value;
                    }
                    if (logic === ComparatorType.JSONata) next.property = '';
                    update(next);
                }}
            >
                ${!operators.some(([value]) => value === rule.logic) ? html`<option value=${rule.logic}>${rule.logic}</option>` : ''}${operators.map(([value, text]) => html`<option value=${value} ?selected=${value === rule.logic}>${text}</option>`)}
            </select>
            <ha-ws-typed-input
                .label=${i18n('ha-get-entities.label.value')}
                .types=${typesFor(rule)}
                .type=${rule.valueType}
                .value=${rule.value}
                @value-changed=${(e: CustomEvent<{ type: string; value: string }>) => update({ ...current(), value: e.detail.value, valueType: e.detail.type })}
            ></ha-ws-typed-input>
        </div>`;
    };
    list.value = rules.map((rule) => ({ ...rule }));
}
