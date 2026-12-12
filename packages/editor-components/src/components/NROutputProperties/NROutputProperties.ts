import '../NRTypedInput/NRTypedInput.js';

import { css, html, LitElement } from 'lit';
import { property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import Sortable from 'sortablejs';

import { defineElement } from '../../utils/define-element.js';

export interface OutputPropertyRow {
    id: string;
    keyType: string;
    keyValue: string;
    valueType: string;
    valueValue: string;
}

export interface OutputPropertyValue {
    keyType: string;
    keyValue: string;
    valueType: string;
    valueValue: string;
}

export class NROutputProperties extends LitElement {
    @property({ type: Array }) keyTypes: string[] = ['msg', 'flow', 'global'];
    @property({ type: Array }) valueTypes: string[] = [
        'str',
        'num',
        'bool',
        'json',
        'msg',
    ];

    @property({ type: Boolean, attribute: 'show-header' }) showHeader = true;

    @state() private _rows: OutputPropertyRow[] = [];
    private _nextId = 1;
    private _sortableInstance: Sortable | null = null;

    static styles = css`
        :host {
            display: block;
            font-family: var(
                --nrwc-font-family,
                'Helvetica Neue',
                Arial,
                Helvetica,
                sans-serif
            );
            font-size: var(--nrwc-font-size, 14px);
        }

        .container {
            border: 1px solid var(--nrwc-border-color-subtle, #dddddd);
            border-radius: var(--vaadin-radius-m, 4px);
            background: var(--nrwc-input-background, #fff);
        }

        .title {
            padding: 6px 10px;
            font-size: 13px;
            color: var(--nrwc-text-color, #555);
            background: var(--nrwc-background-subtle, #f7f7f7);
            border-bottom: 1px solid var(--nrwc-border-color-subtle, #dddddd);
        }

        .rows-container {
            display: flex;
            flex-direction: column;
        }

        .property-row {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            padding: 4px 0;
            border-bottom: 1px solid var(--nrwc-border-color-subtle, #dddddd);
            gap: 2px 0;
        }

        .property-row:last-child {
            border-bottom: none;
        }

        .drag-handle {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 28px;
            min-width: 28px;
            cursor: grab;
            color: var(--nrwc-text-color-disabled, #bbb);
            font-size: 12px;
            user-select: none;
            align-self: stretch;
            flex-shrink: 0;
        }

        .drag-handle:hover {
            color: var(--nrwc-text-color-secondary, #888);
        }

        .drag-handle:active {
            cursor: grabbing;
        }

        .equals {
            padding: 0 6px;
            font-size: 12px;
            color: var(--nrwc-text-color-secondary, #888);
            user-select: none;
            flex-shrink: 0;
        }

        .input-wrapper {
            flex: 1 1 0%;
            min-width: 80px;
        }

        .input-wrapper.input-key {
            flex: 1 1 0%;
        }

        .input-wrapper.input-value {
            flex: 2 1 0%;
        }

        .input-wrapper ha-ws-typed-input {
            width: 100%;
        }

        button.remove {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 24px;
            min-width: 24px;
            height: 24px;
            margin: 0 6px;
            padding: 0;
            background: none;
            border: 1px solid var(--nrwc-border-color-subtle, #dddddd);
            border-radius: 2px;
            color: var(--nrwc-text-color-secondary, #888);
            font-size: 14px;
            line-height: 1;
            cursor: pointer;
            transition:
                color 0.15s,
                border-color 0.15s;
            flex-shrink: 0;
        }

        button.remove:hover {
            color: var(--nrwc-text-color-error, #ad1625);
            border-color: var(--nrwc-border-color-error, #df2935);
        }

        /* Small screens: toolbar row (handle + remove) on top, inputs stacked below */
        @media (max-width: 480px) {
            .property-row {
                display: grid;
                grid-template-columns: auto 1fr auto;
                grid-template-rows: auto auto auto;
                gap: 4px 0;
                padding: 6px 0;
            }

            .drag-handle {
                grid-column: 1;
                grid-row: 1;
                width: 24px;
                min-width: 24px;
            }

            button.remove {
                grid-column: 3;
                grid-row: 1;
                margin: 0 4px;
                align-self: center;
            }

            .input-wrapper:first-of-type {
                grid-column: 1 / -1;
                grid-row: 2;
                padding: 0 4px;
            }

            .input-wrapper:last-of-type {
                grid-column: 1 / -1;
                grid-row: 3;
                padding: 0 4px;
            }

            .equals {
                display: none;
            }
        }

        .footer {
            padding: 4px 10px;
            border-top: 1px solid var(--nrwc-border-color-subtle, #dddddd);
            line-height: 1;
            display: flex;
        }

        button.add {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 4px 8px;
            margin: 0;
            background: var(--nrwc-button-background, #efefef);
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: var(--vaadin-radius-s, 3px);
            color: inherit;
            font-family: inherit;
            font-size: 12px;
            cursor: pointer;
            line-height: 1;
            width: auto;
            flex: none;
            transition: all 0.2s;
        }

        button.add:hover {
            background: var(--nrwc-background-hover, #e6e6e6);
            border-color: var(--nrwc-border-color-strong, #bbbbbb);
        }

        button.add:active {
            background: var(--nrwc-background-inactive, #f0f0f0);
        }

        .add-icon {
            font-size: 13px;
        }

        .property-row.sortable-ghost {
            opacity: 0.4;
            background: var(--nrwc-background-inactive, #f0f0f0);
        }

        .property-row.sortable-chosen {
            background: var(--nrwc-input-background, #fff);
            box-shadow: 0 2px 8px var(--nrwc-shadow, rgba(0, 0, 0, 0.2));
        }

        .property-row.sortable-drag {
            opacity: 0 !important;
        }

        .empty-state {
            padding: var(--vaadin-padding-l, 16px);
            text-align: center;
            color: var(--nrwc-text-color-secondary, #888);
            font-style: italic;
            font-size: 12px;
        }
    `;

    disconnectedCallback() {
        super.disconnectedCallback();
        this._destroySortable();
    }

    protected updated() {
        this._initSortable();
    }

    private _initSortable() {
        const container = this.shadowRoot?.querySelector(
            '.rows-container',
        ) as HTMLElement | null;
        if (!container) return;

        // Destroy existing instance before (re-)creating
        if (this._sortableInstance) {
            this._destroySortable();
        }

        if (this._rows.length > 0) {
            this._sortableInstance = new Sortable(container, {
                animation: 150,
                handle: '.drag-handle',
                ghostClass: 'sortable-ghost',
                chosenClass: 'sortable-chosen',
                dragClass: 'sortable-drag',
                onEnd: (evt) => {
                    const { oldIndex, newIndex } = evt;
                    if (
                        oldIndex == null ||
                        newIndex == null ||
                        oldIndex === newIndex
                    )
                        return;

                    // Sortable physically moved evt.item out of its Lit-tracked
                    // position (outside the comment-node markers Lit uses).
                    // Remove it immediately — Lit will recreate just this one
                    // element in the correct position while keeping all other
                    // rows' existing elements (and their combo-boxes) intact.
                    evt.item?.remove();

                    // Reorder data with stable IDs so only the moved row's
                    // element is recreated; all others are reused in place.
                    const updated = [...this._rows];
                    const [moved] = updated.splice(oldIndex, 1);
                    updated.splice(newIndex, 0, moved);

                    // Give the moved row a new ID so Lit sees it as new and
                    // creates a fresh element for it in the correct position.
                    moved.id = `row-${this._nextId++}`;

                    this._rows = updated;
                    this.requestUpdate('_rows');
                    this._dispatchChangeEvent();
                },
            });
        }
    }

    private _destroySortable() {
        if (this._sortableInstance) {
            this._sortableInstance.destroy();
            this._sortableInstance = null;
        }
    }

    /**
     * Get the current output properties values (without internal IDs)
     */
    getValues(): OutputPropertyValue[] {
        return this._rows.map((row) => ({
            keyType: row.keyType,
            keyValue: row.keyValue,
            valueType: row.valueType,
            valueValue: row.valueValue,
        }));
    }

    /**
     * Set the output properties values
     */
    setValues(values: OutputPropertyValue[]): void {
        this._rows = values.map((val) => ({
            id: `row-${this._nextId++}`,
            keyType: val.keyType,
            keyValue: val.keyValue,
            valueType: val.valueType,
            valueValue: val.valueValue,
        }));
        this.requestUpdate();
        this._dispatchChangeEvent();
    }

    private _addRow(): void {
        const newRow: OutputPropertyRow = {
            id: `row-${this._nextId++}`,
            // Default to the first allowed type, so the data matches what the row shows.
            keyType: this.keyTypes[0] ?? 'msg',
            keyValue: '',
            valueType: this.valueTypes[0] ?? 'str',
            valueValue: '',
        };
        this._destroySortable();
        this._rows = [...this._rows, newRow];
        this._dispatchChangeEvent();
    }

    private _removeRow(id: string): void {
        this._destroySortable();
        this._rows = this._rows.filter((row) => row.id !== id);
        this._dispatchChangeEvent();
    }

    private _handleKeyChange(id: string, event: CustomEvent): void {
        const { type, value } = event.detail;
        const rowIndex = this._rows.findIndex((row) => row.id === id);
        if (rowIndex !== -1) {
            this._rows[rowIndex] = {
                ...this._rows[rowIndex],
                keyType: type,
                keyValue: value,
            };
            this.requestUpdate();
            this._dispatchChangeEvent();
        }
    }

    private _handleValueChange(id: string, event: CustomEvent): void {
        const { type, value } = event.detail;
        const rowIndex = this._rows.findIndex((row) => row.id === id);
        if (rowIndex !== -1) {
            this._rows[rowIndex] = {
                ...this._rows[rowIndex],
                valueType: type,
                valueValue: value,
            };
            this.requestUpdate();
            this._dispatchChangeEvent();
        }
    }

    private _dispatchChangeEvent(): void {
        this.dispatchEvent(
            new CustomEvent('values-changed', {
                detail: { values: this.getValues() },
                bubbles: true,
                composed: true,
            }),
        );
    }

    render() {
        return html`
            <div class="container">
                ${this.showHeader ? html`<div class="title">Output properties</div>` : ''}
                <div class="rows-container">
                    ${
                        this._rows.length === 0
                            ? html`<div class="empty-state">
                                  No output properties defined. Click "+ Add" to
                                  create one.
                              </div>`
                            : repeat(
                                  this._rows,
                                  (row) => row.id,
                                  (row) => html`
                                      <div
                                          class="property-row"
                                          data-row-id=${row.id}
                                      >
                                          <span
                                              class="drag-handle"
                                              title="Drag to reorder"
                                          >
                                              ⋮⋮
                                          </span>
                                          <div class="input-wrapper input-key">
                                              <ha-ws-typed-input
                                                  .types=${this.keyTypes}
                                                  .type=${row.keyType}
                                                  .value=${row.keyValue}
                                                  @value-changed=${(e: CustomEvent) => this._handleKeyChange(row.id, e)}
                                              ></ha-ws-typed-input>
                                          </div>
                                          <span class="equals">=</span>
                                          <div
                                              class="input-wrapper input-value"
                                          >
                                              <ha-ws-typed-input
                                                  .types=${this.valueTypes}
                                                  .type=${row.valueType}
                                                  .value=${row.valueValue}
                                                  @value-changed=${(e: CustomEvent) => this._handleValueChange(row.id, e)}
                                              ></ha-ws-typed-input>
                                          </div>
                                          <button
                                              class="remove"
                                              @click=${() => this._removeRow(row.id)}
                                              title="Remove"
                                          >
                                              &times;
                                          </button>
                                      </div>
                                  `,
                              )
                    }
                </div>
                <div class="footer">
                    <button class="add" @click=${this._addRow}>
                        <span class="add-icon">+</span> Add
                    </button>
                </div>
            </div>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-output-properties': NROutputProperties;
    }
}

defineElement('ha-ws-output-properties', NROutputProperties);
