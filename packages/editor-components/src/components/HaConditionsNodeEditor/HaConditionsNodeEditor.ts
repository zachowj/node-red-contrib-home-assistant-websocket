import '@vaadin/details';
import '../NROutputProperties/NROutputProperties.js';

import { css, html, LitElement } from 'lit';
import { property, state } from 'lit/decorators.js';

import type { ConditionNode } from '../../utils/condition-utils.js';
import { ensureIds, removeIds } from '../../utils/condition-utils.js';
import { defineElement } from '../../utils/define-element.js';
import { BUILTIN_CONDITION_TYPES } from '../HaConditionsEditor/HaConditionsEditor.js';
import type { OutputPropertyValue } from '../NROutputProperties/NROutputProperties.js';

const FIXED_CONDITION_TYPES = [
    BUILTIN_CONDITION_TYPES.entity,
    BUILTIN_CONDITION_TYPES.context,
];

export interface OutputItem {
    id: string;
    title: string;
    conditions: ConditionNode;
    outputMode: 'default' | 'custom';
    outputProperties?: OutputPropertyValue[];
}

export interface OutputValue {
    title: string;
    conditions: ConditionNode;
    outputMode: 'default' | 'custom';
    outputProperties?: OutputPropertyValue[];
}

export class HaConditionsNodeEditor extends LitElement {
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
        .footer {
            display: flex;
            align-items: center;
            gap: var(--vaadin-gap-m, 12px);
            padding: var(--vaadin-padding-m, 12px);
            background-color: var(--nrwc-background-subtle, #f7f7f7);
            border-radius: var(--vaadin-radius-m, 4px);
            margin-top: var(--vaadin-gap-m, 12px);
        }
        button.add {
            padding: var(--vaadin-padding-xs, 6px) var(--vaadin-padding-m, 12px);
            background-color: var(--nrwc-action-background, #ad1625);
            color: var(--nrwc-action-color, #eee);
            border: none;
            border-radius: var(--vaadin-radius-m, 4px);
            font-family: inherit;
            font-size: var(--nrwc-font-size, 14px);
            font-weight: 500;
            cursor: pointer;
            transition: background-color 0.1s;
        }
        button.add:hover {
            background-color: var(--nrwc-action-background-hover, #6e0a1e);
        }
        button.add:active {
            background-color: var(--nrwc-action-background-hover, #6e0a1e);
        }
        .panel-actions {
            display: flex;
            gap: var(--vaadin-gap-s, 8px);
            align-items: center;
            width: 100%;
        }
        .panel-actions button {
            padding: var(--vaadin-padding-xs, 6px) var(--vaadin-padding-s, 8px);
            background-color: var(--nrwc-border-color-error, #df2935);
            color: #fff;
            border: none;
            border-radius: var(--vaadin-radius-s, 3px);
            font-family: inherit;
            font-size: var(--nrwc-font-size, 14px);
            cursor: pointer;
            transition: background-color 0.1s;
        }
        .panel-actions button:hover {
            background-color: var(--nrwc-text-color-error, #ad1625);
        }
        .panel-title {
            font-weight: 600;
            font-size: var(--nrwc-font-size, 14px);
            color: var(--nrwc-text-color, #555);
        }
        .conditions-title {
            font-weight: 600;
            font-size: var(--nrwc-font-size, 14px);
            color: var(--nrwc-text-color-secondary, #888);
            margin-bottom: var(--vaadin-gap-s, 8px);
        }
        .output-mode-section {
            margin-top: var(--vaadin-gap-m, 12px);
        }
        .output-mode-label {
            font-weight: 600;
            font-size: var(--nrwc-font-size, 14px);
            color: var(--nrwc-text-color-secondary, #888);
            margin-bottom: var(--vaadin-gap-xs, 6px);
        }
        select.output-mode {
            padding: var(--vaadin-padding-xs, 6px) var(--vaadin-padding-s, 8px);
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: var(--vaadin-radius-s, 3px);
            font-family: inherit;
            font-size: var(--nrwc-font-size, 14px);
            background-color: var(--nrwc-input-background, #fff);
            color: var(--nrwc-text-color, #555);
            cursor: pointer;
        }
        .output-properties-wrapper {
            margin-top: var(--vaadin-gap-s, 8px);
        }
    `;

    @property({ type: Boolean }) collapsible = true;

    @state() _outputs: OutputItem[] = [];

    @property({ type: Array })
    get outputs(): OutputItem[] {
        return this._outputs;
    }

    set outputs(val: OutputItem[]) {
        this._outputs = Array.isArray(val) ? val : [];
        this.requestUpdate();
        this._emitChange();
    }

    /** jQuery .val() compatibility — get/set outputs as an object via getValues()/setValues(). */
    get value(): OutputValue[] {
        return this.getValues();
    }

    set value(v: OutputValue[] | string) {
        if (typeof v === 'string') {
            try {
                this.setValues(v ? (JSON.parse(v) as OutputValue[]) : []);
            } catch {
                // ignore invalid JSON
            }
        } else {
            this.setValues(Array.isArray(v) ? v : []);
        }
    }

    connectedCallback() {
        super.connectedCallback();
        // pre-populate with a single output by default
        if (!this._outputs.length) this._outputs = [this._createOutput()];
    }

    private _createOutput(): OutputItem {
        return {
            id: crypto?.randomUUID?.() ?? `o-${Date.now()}`,
            title: `Output ${this._outputs.length + 1}`,
            outputMode: 'default' as const,
            conditions: { condition: 'and', conditions: [] },
        };
    }

    private _renumberOutputs(): void {
        this._outputs = this._outputs.map((output, i) => ({
            ...output,
            title: `Output ${i + 1}`,
        }));
    }

    public addOutput(output?: OutputItem) {
        const newIndex = this._outputs.length;
        if (output) {
            this._outputs = [...this._outputs, output];
        } else {
            this._outputs = [...this._outputs, this._createOutput()];
        }
        this._renumberOutputs();
        this._emitChange();

        // Open the newly created output after render
        this.updateComplete.then(() => {
            const details = this.shadowRoot?.querySelectorAll('vaadin-details');
            if (details && details[newIndex]) {
                (details[newIndex] as Element & { opened: boolean }).opened =
                    true;
            }
        });
    }

    public removeOutput(index: number) {
        this._outputs = this._outputs.filter((_, i) => i !== index);
        this._renumberOutputs();
        this._emitChange();
    }

    // private shim methods used by the template event handlers
    private _addOutput() {
        this.addOutput();
    }

    private _removeOutput(index: number) {
        this.removeOutput(index);
    }

    private _onOutputModeChanged(index: number, e: Event) {
        const select = e.target as HTMLSelectElement;
        const mode = select.value as 'default' | 'custom';
        const outputs = [...this._outputs];
        if (mode === 'default') {
            outputs[index] = {
                ...outputs[index],
                outputMode: mode,
                outputProperties: undefined,
            };
        } else {
            outputs[index] = {
                ...outputs[index],
                outputMode: mode,
                outputProperties: outputs[index].outputProperties ?? [],
            };
        }
        this._outputs = outputs;
        this._emitChange();
        if (mode === 'custom') {
            this.updateComplete.then(() => this._syncOutputProperties(index));
        }
    }

    /** Push stored outputProperties into the ha-ws-output-properties element for a given output index */
    private _syncOutputProperties(index: number) {
        const details = this.shadowRoot?.querySelectorAll('vaadin-details');
        if (!details?.[index]) return;
        const el = details[index].querySelector('ha-ws-output-properties') as
            (Element & { setValues: (props: unknown[]) => void }) | null;
        const props = this._outputs[index]?.outputProperties;
        if (el && props?.length) {
            el.setValues(props);
        }
    }

    private _onOutputPropertiesChanged(index: number, e: CustomEvent) {
        const outputs = [...this._outputs];
        outputs[index] = {
            ...outputs[index],
            outputProperties: e.detail.values,
        };
        this._outputs = outputs;
        this._emitChange();
    }

    private _onConditionsChanged(index: number, e: CustomEvent) {
        const outputs = [...this._outputs];
        outputs[index] = { ...outputs[index], conditions: e.detail.conditions };
        this._outputs = outputs;
        this._emitChange();
    }

    private _emitChange() {
        this.dispatchEvent(
            new CustomEvent('outputs-changed', {
                detail: { outputs: this._outputs },
                bubbles: true,
                composed: true,
            }),
        );
    }

    /**
     * Returns a simplified external representation of the outputs suitable for
     * storage or serialization. IDs are removed from the returned objects so the
     * consumer doesn't rely on internal identifiers.
     */
    getValues(): OutputValue[] {
        return this._outputs.map((o) => {
            const val: OutputValue = {
                title: o.title,
                conditions: removeIds(o.conditions),
                outputMode: o.outputMode,
            };
            if (o.outputMode === 'custom' && o.outputProperties) {
                val.outputProperties = o.outputProperties;
            }
            return val;
        });
    }

    /**
     * Replaces the internal outputs with the provided external model. Each
     * output will be assigned a stable id internally (if not provided) and the
     * conditions are ensured to have stable IDs for internal operations.
     */
    setValues(values: OutputValue[]): void {
        if (!Array.isArray(values)) return;
        const outputs = values.map((v, i) => ({
            id: crypto?.randomUUID?.() ?? `o-${Date.now()}-${i}`,
            title: `Output ${i + 1}`,
            conditions: ensureIds(
                v.conditions ?? { condition: 'and', conditions: [] },
            ),
            outputMode: v.outputMode ?? ('default' as const),
            outputProperties: v.outputProperties,
        }));
        this._outputs = outputs;
        this.requestUpdate();
        this._emitChange();
        // Hydrate any custom output properties after render
        this.updateComplete.then(() => {
            outputs.forEach((o, i) => {
                if (o.outputMode === 'custom') this._syncOutputProperties(i);
            });
        });
    }

    render() {
        return html`
            ${this._outputs.map(
                (output, i) => html`
                    <vaadin-details theme="filled" opened>
                        <div slot="summary" class="panel-actions">
                            <div class="panel-title">${output.title}</div>
                            <div style="flex:1"></div>
                            <button @click=${() => this._removeOutput(i)}>
                                Remove
                            </button>
                        </div>
                        <div class="conditions-title">Conditions</div>
                        <ha-ws-conditions-editor
                            .conditionTypes=${FIXED_CONDITION_TYPES}
                            .conditions=${output.conditions}
                            @conditions-changed=${(e: CustomEvent) => this._onConditionsChanged(i, e)}
                        >
                        </ha-ws-conditions-editor>
                        <div class="output-mode-section">
                            <div class="output-mode-label">
                                Output Properties
                                <select
                                    class="output-mode"
                                    .value=${output.outputMode}
                                    @change=${(e: Event) => this._onOutputModeChanged(i, e)}
                                >
                                    <option value="default">Use default</option>
                                    <option value="custom">Custom</option>
                                </select>
                            </div>
                            ${
                                output.outputMode === 'custom'
                                    ? html`
                                          <div
                                              class="output-properties-wrapper"
                                          >
                                              <ha-ws-output-properties
                                                  .showHeader=${false}
                                                  @values-changed=${(e: CustomEvent) => this._onOutputPropertiesChanged(i, e)}
                                              ></ha-ws-output-properties>
                                          </div>
                                      `
                                    : ''
                            }
                        </div>
                    </vaadin-details>
                `,
            )}
            <div class="footer">
                <button class="add" @click=${() => this._addOutput()}>
                    + Add Output
                </button>
            </div>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-conditions-node-editor': HaConditionsNodeEditor;
    }
}

defineElement('ha-ws-conditions-node-editor', HaConditionsNodeEditor);
