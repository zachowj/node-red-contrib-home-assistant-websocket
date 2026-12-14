import '@ha-websocket/editor-components/components/HaPropertyCombobox/HaPropertyCombobox';
import '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import '@ha-websocket/editor-components/components/NRSelect/NRSelect';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import { html } from '@ha-websocket/editor-components/template';

import { ComparatorType, TypedInputTypes } from '../../../const';
import { i18n } from '../../../editor/i18n';
import {
    ComparatorPropertyType,
    CustomOutput,
    MessageType,
    PropertyType,
} from '../const';
import {
    comparators,
    items,
    statePaths,
    thisEntityPrefixes,
    valueTypes,
} from './options';

/** The allowed and blocked ports, which come before the custom outputs. */
const FIXED_OUTPUTS = 2;

/** An output with the port its wires are on. The port is never stored. */
export interface OutputRow {
    output: CustomOutput;
    port: number;
}

const messageTypes = [
    [MessageType.Default, 'message_value_option.default'],
    [MessageType.Custom, 'message_value_option.custom'],
    [MessageType.Payload, 'message_value_option.custom_payload'],
];
const propertyTypes = [
    [ComparatorPropertyType.Always, 'comparator_property_value_option.always'],
    [
        ComparatorPropertyType.CurrentState,
        'comparator_property_value_option.if_state',
    ],
    [
        ComparatorPropertyType.PreviousState,
        'comparator_property_value_option.if_prev_state',
    ],
    [
        ComparatorPropertyType.Property,
        'comparator_property_value_option.if_property',
    ],
];
const messageValueTypes = [
    TypedInputTypes.String,
    TypedInputTypes.Number,
    TypedInputTypes.Boolean,
    TypedInputTypes.JSON,
    TypedInputTypes.JSONata,
];

/** The property types that leave nothing for the user to fill in. */
const fixedProperties: Partial<Record<ComparatorPropertyType, string>> = {
    [ComparatorPropertyType.Always]: '',
    [ComparatorPropertyType.CurrentState]:
        statePaths[PropertyType.CurrentState],
    [ComparatorPropertyType.PreviousState]:
        statePaths[PropertyType.PreviousState],
};

function newOutput(): CustomOutput {
    return {
        messageType: MessageType.Default,
        messageValue: '',
        messageValueType: TypedInputTypes.JSON,
        comparatorPropertyType: ComparatorPropertyType.Always,
        comparatorPropertyValue: '',
        comparatorType: ComparatorType.Is,
        comparatorValue: '',
        comparatorValueDataType: TypedInputTypes.String,
    };
}

function withPropertyType(
    output: CustomOutput,
    comparatorPropertyType: ComparatorPropertyType,
): CustomOutput {
    const next = { ...output, comparatorPropertyType };
    // a state's path is not a property the user chose
    if (
        comparatorPropertyType in fixedProperties ||
        output.comparatorPropertyType in fixedProperties
    ) {
        next.comparatorPropertyValue = '';
    }
    return next;
}

export function setupOutputs(
    list: NREditableList<OutputRow>,
    outputs: CustomOutput[],
    server: () => string,
) {
    // a new row takes a port no stored output has had
    let nextPort = FIXED_OUTPUTS + outputs.length;

    list.label = i18n('trigger-state.label.custom_outputs');
    list.sortable = true;
    list.createItem = () => ({ output: newOutput(), port: nextPort++ });
    list.renderItem = (row, index, update) => {
        const { output } = row;
        const current = () => list.value[index] ?? row;
        const change = (changes: Partial<CustomOutput>) =>
            update({
                ...current(),
                output: { ...current().output, ...changes },
            });
        const always =
            output.comparatorPropertyType === ComparatorPropertyType.Always;
        const fixedProperty = output.comparatorPropertyType in fixedProperties;

        return html`<div
            style="display:grid;grid-template-columns:160px minmax(0,1fr);gap:5px;width:100%;align-items:center"
        >
            <ha-ws-select
                .label=${i18n('trigger-state.label.message')}
                .items=${items(messageTypes)}
                .value=${output.messageType}
                @value-changed=${(e: CustomEvent<{ value: MessageType }>) => change({ messageType: e.detail.value })}
            ></ha-ws-select>
            ${
                output.messageType === MessageType.Default
                    ? html`<span></span>`
                    : html`<ha-ws-typed-input
                          .label=${i18n('trigger-state.label.message_value')}
                          .types=${messageValueTypes}
                          .type=${output.messageValueType}
                          .value=${output.messageValue}
                          @value-changed=${(e: CustomEvent<{ type: TypedInputTypes; value: string }>) => change({ messageValueType: e.detail.type, messageValue: e.detail.value })}
                      ></ha-ws-typed-input>`
            }
            <ha-ws-select
                .label=${i18n('trigger-state.label.send_if')}
                .items=${items(propertyTypes)}
                .value=${output.comparatorPropertyType}
                @value-changed=${(e: CustomEvent<{ value: ComparatorPropertyType }>) => change(withPropertyType(current().output, e.detail.value))}
            ></ha-ws-select>
            <ha-ws-property-combobox
                bare
                .label=${i18n('trigger-state.label.property')}
                .serverId=${server()}
                .prefixes=${thisEntityPrefixes}
                .value=${fixedProperty ? '' : output.comparatorPropertyValue}
                .disabled=${fixedProperty}
                @value-changed=${(e: CustomEvent<{ value: string }>) => change({ comparatorPropertyValue: e.detail.value })}
            ></ha-ws-property-combobox>
            <ha-ws-select
                .label=${i18n('trigger-state.label.comparator')}
                .items=${items(comparators)}
                .value=${output.comparatorType}
                .disabled=${always}
                @value-changed=${(e: CustomEvent<{ value: ComparatorType }>) => change({ comparatorType: e.detail.value })}
            ></ha-ws-select>
            ${
                always
                    ? html`<span></span>`
                    : html`<ha-ws-typed-input
                          .label=${i18n('trigger-state.label.value')}
                          .types=${valueTypes}
                          .type=${output.comparatorValueDataType}
                          .value=${output.comparatorValue}
                          @value-changed=${(e: CustomEvent<{ type: TypedInputTypes; value: string }>) => change({ comparatorValueDataType: e.detail.type, comparatorValue: e.detail.value })}
                      ></ha-ws-typed-input>`
            }
        </div>`;
    };
    list.value = outputs.map((output, index) => ({
        output: { ...output },
        port: FIXED_OUTPUTS + index,
    }));
}

/** The outputs to store: a state's property path is the state's own. */
export function getOutputs(list: NREditableList<OutputRow>): CustomOutput[] {
    return list.value.map(({ output }) => ({
        ...output,
        comparatorPropertyValue:
            fixedProperties[output.comparatorPropertyType] ??
            output.comparatorPropertyValue,
    }));
}

/**
 * Node-RED's map of old to new port numbers, which moves the wires with their
 * output: -1 for a removed output, and a new output's key is one no wire is on.
 */
export function getPortMap(
    list: NREditableList<OutputRow>,
    storedOutputs: number,
): Record<number, number> {
    const map: Record<number, number> = {};
    for (let port = 0; port < FIXED_OUTPUTS + storedOutputs; port++) {
        map[port] = port < FIXED_OUTPUTS ? port : -1;
    }
    list.value.forEach(({ port }, index) => {
        map[port] = FIXED_OUTPUTS + index;
    });
    return map;
}
