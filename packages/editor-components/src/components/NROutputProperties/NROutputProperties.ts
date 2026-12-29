import '../NREditableList/NREditableList.js';

import { css, html, LitElement } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import { ValueElementMixin } from '../../utils/value-element.js';
import {
    NRTypedInput,
    type TypedInputType,
} from '../NRTypedInput/NRTypedInput.js';

/** One output property, as a node stores it. */
export interface OutputProperty {
    property: string;
    propertyType: string;
    value: string;
    valueType: string;
}

/** Whether two lists have the same rows, with their keys in any order. */
function sameRows(a: OutputProperty[], b: OutputProperty[]): boolean {
    const sorted = (rows: OutputProperty[]) =>
        JSON.stringify(rows.map((row) => Object.entries(row).sort()));
    return sorted(a) === sorted(b);
}

/**
 * The list of a node's output properties: what to set, and what to set it to.
 *
 * `value` is the stored array, read and written by the node editor. A row is
 * kept as given until the user edits it, including a `valueType` that isn't in
 * `valueTypes` (shown as "unavailable"), also when `valueTypes` changes.
 *
 * `valueTypes` takes the node's custom types as full type objects: the object's
 * `value` is what a row stores, e.g. `triggerId` for "entity id".
 *
 * `defaults` are the rows of a node whose kind decides them: when it changes
 * while `value` still equals the old ones, `value` takes the new ones. Setting
 * it the first time leaves `value` alone.
 *
 * Fires `change` `{value}` with the new array, on user input only.
 *
 * Tag: `<ha-ws-output-properties>`
 */
export class NROutputProperties extends ValueElementMixin<
    typeof LitElement,
    unknown[]
>(LitElement) {
    declare value: OutputProperty[];

    @property({ attribute: false }) propertyTypes: (string | TypedInputType)[] =
        ['msg', 'flow', 'global'];

    @property({ attribute: false }) valueTypes: (string | TypedInputType)[] = [
        'str',
        'num',
        'bool',
        'json',
        'msg',
    ];

    /** The `valueType` of a new row. */
    @property({ attribute: 'default-value-type' }) defaultValueType = 'str';
    @property({ attribute: false }) showHeader = true;

    private _defaults?: OutputProperty[];

    get defaults(): OutputProperty[] | undefined {
        return this._defaults;
    }

    set defaults(defaults: OutputProperty[] | undefined) {
        const previous = this._defaults;
        this._defaults = defaults;
        if (
            previous &&
            defaults &&
            !sameRows(previous, defaults) &&
            sameRows(this.value, previous)
        ) {
            this.value = defaults.map((row) => ({ ...row }));
        }
    }

    constructor() {
        super();
        this.upgradeProperties('defaults');
        // a value set before the element was defined is already in place
        if (!this.value) this.value = [];
    }

    static styles = css`
        :host {
            display: block;
        }
    `;

    private _createRow = (): OutputProperty => {
        const [first = 'msg'] = this.propertyTypes;
        const valueType = this.defaultValueType;
        const definition = this.valueTypes.find(
            (type) => typeof type !== 'string' && type.value === valueType,
        );
        return {
            property: '',
            propertyType: typeof first === 'string' ? first : first.value,
            // what the row's picker shows, for a type with options
            value: NRTypedInput.initialValue(definition ?? valueType),
            valueType,
        };
    };

    // The list's rows are in its shadow root, so row styles are inline
    private _renderRow(
        item: OutputProperty,
        update: (item: OutputProperty) => void,
    ) {
        return html`<ha-ws-typed-input
                style="flex: 2 1 0%; min-width: 80px"
                label=${t('common.property')}
                .types=${this.propertyTypes}
                .type=${item.propertyType ?? 'msg'}
                .value=${item.property ?? ''}
                @value-changed=${({ detail }: CustomEvent) =>
                    update({
                        ...item,
                        property: detail.value,
                        propertyType: detail.type,
                    })}
            ></ha-ws-typed-input>
            <span aria-hidden="true" style="flex: none">=</span>
            <ha-ws-typed-input
                style="flex: 3 1 0%; min-width: 80px"
                label=${t('common.value')}
                .types=${this.valueTypes}
                .type=${item.valueType ?? 'str'}
                .value=${item.value ?? ''}
                @value-changed=${({ detail }: CustomEvent) =>
                    update({
                        ...item,
                        value: detail.value,
                        valueType: detail.type,
                    })}
            ></ha-ws-typed-input>`;
    }

    override render() {
        // The list's `change` leaves this element as its own; `value` is
        // updated first, on the way out. `renderItem` is a new function on each
        // render so that the rows follow a change of types.
        return html`<ha-ws-editable-list
            sortable
            label=${this.showHeader ? t('outputProperties.title') : ''}
            .value=${this.value}
            .createItem=${this._createRow}
            .renderItem=${(
                item: OutputProperty,
                _index: number,
                update: (item: OutputProperty) => void,
            ) => this._renderRow(item, update)}
            @change=${(e: CustomEvent<{ value: OutputProperty[] }>) => {
                this.value = e.detail.value;
            }}
        ></ha-ws-editable-list>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-output-properties': NROutputProperties;
    }
}

defineElement('ha-ws-output-properties', NROutputProperties);
