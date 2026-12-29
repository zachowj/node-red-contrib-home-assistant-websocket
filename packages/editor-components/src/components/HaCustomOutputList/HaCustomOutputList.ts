import '../HaPropertyCombobox/HaPropertyCombobox.js';
import '../NREditableList/NREditableList.js';
import '../NRSelect/NRSelect.js';
import '../NRTypedInput/NRTypedInput.js';

import {
    ComparatorPropertyType,
    ComparatorType,
    type CustomOutput,
    MessageType,
    TypedInputTypes,
} from '@ha-websocket/migrations';
import { css, html, LitElement } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { FIXED_OUTPUTS, getPortMap } from '../../utils/port-map.js';
import { rowGridStyle } from '../../utils/row-grid.js';
import {
    comparatorItems,
    statePaths,
    thisEntityPrefixes,
    valueTypeFor,
    valueTypesFor,
} from '../../utils/state-comparisons.js';
import { t } from '../../utils/translate.js';
import { ValueElementMixin } from '../../utils/value-element.js';
import type { RenderItem } from '../NREditableList/NREditableList.js';

/** An output with the port its wires are on. The port is never stored. */
interface OutputRow {
    output: CustomOutput;
    port: number;
}

const messageTypeItems = () => [
    {
        value: MessageType.Default,
        label: t('customOutputList.messageType.default'),
    },
    {
        value: MessageType.Custom,
        label: t('customOutputList.messageType.custom'),
    },
    {
        value: MessageType.Payload,
        label: t('customOutputList.messageType.payload'),
    },
];
const propertyTypeItems = () =>
    Object.values(ComparatorPropertyType).map((value) => ({
        value,
        label: t(`customOutputList.sendWhen.${value}`),
    }));
const messageValueTypes = [
    TypedInputTypes.String,
    TypedInputTypes.Number,
    TypedInputTypes.Boolean,
    TypedInputTypes.JSON,
    TypedInputTypes.JSONata,
];

/** Whether the property type leaves no path for the user to fill in. */
const takesNoPath = (type: ComparatorPropertyType) =>
    type === ComparatorPropertyType.Always || type in statePaths;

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
        takesNoPath(comparatorPropertyType) ||
        takesNoPath(output.comparatorPropertyType)
    ) {
        next.comparatorPropertyValue = '';
    }
    return next;
}

/**
 * The custom outputs of trigger-state: a sortable `ha-ws-editable-list` with a
 * message and a condition per row. `value` is the outputs as edited: the
 * property of a current or previous state is left as it is, for the node to
 * fill in on save.
 *
 * `portMap` is Node-RED's map of old to new ports since `value` was set, which
 * keeps each output's wires with it.
 *
 * Fires `change` `{value}` with the new array, on user input only.
 *
 * Tag: `<ha-ws-custom-output-list>`
 */
export class HaCustomOutputList extends ValueElementMixin<
    typeof LitElement,
    CustomOutput[]
>(LitElement) {
    @property() label = '';
    /** The server config whose data the rows' controls show. */
    @property({ attribute: 'server-id' }) serverId = '';

    static styles = css`
        :host {
            display: block;
        }
    `;

    private _rows: OutputRow[] = [];
    /** The `value` that `_rows` belongs to. */
    private _rowsFor?: CustomOutput[];
    /** How many outputs the node editor set. */
    private _stored = 0;
    private _nextPort = FIXED_OUTPUTS;

    constructor() {
        super();
        // a value set before the element was defined is already in place
        if (!this.value) this.value = [];
    }

    get portMap(): Record<number, number> {
        return getPortMap(
            this._syncRows().map(({ port }) => port),
            this._stored,
        );
    }

    /** A value from the node editor is on the ports the node has. */
    private _syncRows(): OutputRow[] {
        if (this.value !== this._rowsFor) {
            const outputs = Array.isArray(this.value) ? this.value : [];
            this._rowsFor = this.value;
            this._rows = outputs.map((output, index) => ({
                output,
                port: FIXED_OUTPUTS + index,
            }));
            this._stored = outputs.length;
            this._nextPort = FIXED_OUTPUTS + outputs.length;
        }
        return this._rows;
    }

    // a new row takes a port no stored output has had
    private _createRow = (): OutputRow => ({
        output: newOutput(),
        port: this._nextPort++,
    });

    private _onChange(event: CustomEvent<{ value: OutputRow[] }>) {
        event.stopPropagation();
        this._rows = event.detail.value;
        const value = this._rows.map(({ output }) => output);
        this._rowsFor = value;
        this.value = value;
        this.dispatchEvent(
            new CustomEvent('change', {
                detail: { value },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private _renderRow: RenderItem<OutputRow> = (
        row,
        index,
        update,
        serverId,
    ) => {
        const { output } = row;
        const current = () => this._rows[index] ?? row;
        const change = (changes: Partial<CustomOutput>) =>
            update({
                ...current(),
                output: { ...current().output, ...changes },
            });
        const always =
            output.comparatorPropertyType === ComparatorPropertyType.Always;
        const noPath = takesNoPath(output.comparatorPropertyType);

        return html`<div style=${rowGridStyle('160px')}>
            <ha-ws-select
                .label=${t('customOutputList.message')}
                .items=${messageTypeItems()}
                .value=${output.messageType}
                @value-changed=${(e: CustomEvent<{ value: MessageType }>) =>
                    change({ messageType: e.detail.value })}
            ></ha-ws-select>
            ${
                output.messageType === MessageType.Default
                    ? html`<span></span>`
                    : html`<ha-ws-typed-input
                          .label=${t('customOutputList.messageValue')}
                          .types=${messageValueTypes}
                          .type=${output.messageValueType}
                          .value=${output.messageValue}
                          @value-changed=${(
                              e: CustomEvent<{
                                  type: TypedInputTypes;
                                  value: string;
                              }>,
                          ) =>
                              change({
                                  messageValueType: e.detail.type,
                                  messageValue: e.detail.value,
                              })}
                      ></ha-ws-typed-input>`
            }
            <ha-ws-select
                .label=${t('customOutputList.sendIf')}
                .items=${propertyTypeItems()}
                .value=${output.comparatorPropertyType}
                @value-changed=${(
                    e: CustomEvent<{ value: ComparatorPropertyType }>,
                ) => change(withPropertyType(current().output, e.detail.value))}
            ></ha-ws-select>
            <ha-ws-property-combobox
                bare
                .label=${t('common.property')}
                .serverId=${serverId}
                .prefixes=${thisEntityPrefixes}
                .value=${noPath ? '' : output.comparatorPropertyValue}
                .disabled=${noPath}
                @value-changed=${(e: CustomEvent<{ value: string }>) =>
                    change({ comparatorPropertyValue: e.detail.value })}
            ></ha-ws-property-combobox>
            <ha-ws-select
                .label=${t('common.comparatorLabel')}
                .items=${comparatorItems()}
                .value=${output.comparatorType}
                .disabled=${always}
                @value-changed=${(e: CustomEvent<{ value: ComparatorType }>) =>
                    change({
                        comparatorType: e.detail.value,
                        comparatorValueDataType: valueTypeFor(
                            e.detail.value,
                            current().output.comparatorValueDataType,
                        ),
                    })}
            ></ha-ws-select>
            ${
                always
                    ? html`<span></span>`
                    : html`<ha-ws-typed-input
                          .label=${t('common.value')}
                          .types=${valueTypesFor(output.comparatorType)}
                          .type=${output.comparatorValueDataType}
                          .value=${output.comparatorValue}
                          @value-changed=${(
                              e: CustomEvent<{
                                  type: TypedInputTypes;
                                  value: string;
                              }>,
                          ) =>
                              change({
                                  comparatorValueDataType: e.detail.type,
                                  comparatorValue: e.detail.value,
                              })}
                      ></ha-ws-typed-input>`
            }
        </div>`;
    };

    override render() {
        return html`<ha-ws-editable-list
            sortable
            .label=${this.label}
            .serverId=${this.serverId}
            .createItem=${this._createRow}
            .renderItem=${this._renderRow}
            .value=${this._syncRows()}
            @change=${this._onChange}
        ></ha-ws-editable-list>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-custom-output-list': HaCustomOutputList;
    }
}

defineElement('ha-ws-custom-output-list', HaCustomOutputList);
