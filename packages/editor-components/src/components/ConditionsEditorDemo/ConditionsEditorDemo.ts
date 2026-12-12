import { html, LitElement } from 'lit';
import { state } from 'lit/decorators.js';

import type { ConditionNode } from '../../utils/condition-utils.js';
import { defineElement } from '../../utils/define-element.js';
import { BUILTIN_CONDITION_TYPES } from '../HaConditionsEditor/HaConditionsEditor.js';

export class ConditionsEditorDemo extends LitElement {
    @state() private _conditions?: ConditionNode;
    @state() private _jsonOutput = '';

    private _conditionTypes = [
        BUILTIN_CONDITION_TYPES.entity,
        BUILTIN_CONDITION_TYPES.context,
    ];

    connectedCallback() {
        super.connectedCallback();
        this._conditions = {
            condition: 'and',
            conditions: [
                {
                    condition: 'entity',
                    entity: 'light.living_room',
                    property: 'state',
                    logic: 'is',
                    values: [{ value: 'on', valueType: 'str' }],
                },
            ],
        };
        this._updateJson();
    }

    private _handleConditionsChanged(e: CustomEvent) {
        this._conditions = e.detail.conditions;
        this._updateJson();
    }

    private _updateJson() {
        this._jsonOutput = JSON.stringify(this._conditions, null, 2);
    }

    render() {
        return html`
            <style>
                :host {
                    display: block;
                    font-family: 'Helvetica Neue', Arial, Helvetica, sans-serif;
                }
                .container {
                    max-width: 1200px;
                    margin: 0 auto;
                    padding: 20px;
                }
                .header {
                    background: #c00000;
                    color: white;
                    padding: 20px;
                    margin: -20px -20px 20px -20px;
                }
                .header h1 {
                    margin: 0;
                    font-size: 24px;
                }
                .header p {
                    margin: 10px 0 0 0;
                    opacity: 0.9;
                }
                .split-view {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 20px;
                    margin-top: 20px;
                }
                .panel {
                    background: white;
                    border: 1px solid #e0e0e0;
                    border-radius: 4px;
                    padding: 20px;
                }
                .panel h2 {
                    margin-top: 0;
                    font-size: 18px;
                    color: #333;
                    border-bottom: 2px solid #c00000;
                    padding-bottom: 10px;
                }
                .json-output {
                    background: #f5f5f5;
                    border: 1px solid #ddd;
                    border-radius: 3px;
                    padding: 15px;
                    font-family: 'Monaco', 'Menlo', 'Courier New', monospace;
                    font-size: 12px;
                    overflow-x: auto;
                    white-space: pre;
                    max-height: 600px;
                    overflow-y: auto;
                }
                @media (max-width: 768px) {
                    .split-view {
                        grid-template-columns: 1fr;
                    }
                }
            </style>
            <div class="container">
                <div class="header">
                    <h1>🔧 Conditions Editor Demo</h1>
                    <p>
                        Build complex logical conditions with nested AND/OR/NOT
                        groups
                    </p>
                </div>

                <div class="split-view">
                    <div class="panel">
                        <h2>Visual Editor</h2>
                        <ha-ws-conditions-editor
                            .conditionTypes=${this._conditionTypes}
                            .conditions=${this._conditions}
                            @conditions-changed=${this._handleConditionsChanged}
                        ></ha-ws-conditions-editor>
                    </div>

                    <div class="panel">
                        <h2>JSON Output</h2>
                        <div class="json-output">${this._jsonOutput}</div>
                    </div>
                </div>
            </div>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-conditions-editor-demo': ConditionsEditorDemo;
    }
}

defineElement('ha-ws-conditions-editor-demo', ConditionsEditorDemo);
