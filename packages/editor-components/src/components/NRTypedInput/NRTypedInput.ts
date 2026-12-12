import '../VaadinSelectArrow.js';
import '../NRSelect/NRSelect.js';
import '@vaadin/combo-box';
import '@vaadin/multi-select-combo-box';

import type { ComboBox } from '@vaadin/combo-box';
import type { MultiSelectComboBox } from '@vaadin/multi-select-combo-box';
import type { PropertyValues } from 'lit';
import { css, html, LitElement } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

import { defineElement } from '../../utils/define-element.js';

export interface TypedInputType {
    value: string;
    label: string;
    icon?: string;
    hasValue?: boolean;
    showLabel?: boolean;
    options?: TypedInputOption[] | (() => TypedInputOption[]);
    multiple?: boolean;
    default?: string | string[];
    validate?:
        | ((
              value: string,
              options: Record<string, unknown>,
          ) => boolean | string)
        | RegExp;
    parse?: (
        value: string,
        option?: string,
    ) => { value: string; option?: string };
    export?: (value: string, option?: string) => string;
    valueLabel?: (container: HTMLElement, value: string) => void;
    autoComplete?:
        | ((
              value: string,
          ) => AutoCompleteOption[] | Promise<AutoCompleteOption[]>)
        | (() => (
              value: string,
          ) => AutoCompleteOption[] | Promise<AutoCompleteOption[]>);
    expand?:
        | {
              icon?: string;
              minWidth?: number;
              content?: (container: HTMLElement) => unknown;
          }
        | (() => void);
    inputType?: string;
}

export interface TypedInputOption {
    value: string;
    label?: string;
    icon?: string;
    title?: string;
    enabled?: boolean;
    local?: boolean;
    module?: string;
}

export interface AutoCompleteOption {
    value: string;
    label: string | HTMLElement;
    source?: string[];
    i?: number;
}

/**
 * Global settings for NRTypedInput, matching Node-RED's RED.settings pattern.
 * Set via NRTypedInput.setSettings() or directly on window.RED.settings.
 */
export interface NRSettings {
    context?: {
        stores: string[];
        default: string;
    };
}

/** Options for RED.editor.editJSON / editExpression / editBuffer. */
export interface EditorEditOptions {
    value: string;
    stateId?: string;
    focus?: boolean;
    complete: (value: string) => void;
}

declare global {
    interface Window {
        RED?: {
            settings?: NRSettings;
            utils?: {
                getContextKeys?: (
                    scope: string,
                    store: string,
                    searchKey: string,
                ) => Promise<string[]>;
                getEnvVars?: () => string[];
                getNodeLabel?: (
                    node: { name?: string; type: string; id: string },
                    defaultLabel?: string,
                ) => string;
                getNodeColor?: (type: string, def?: unknown) => string;
            };
            editor?: {
                editJSON?: (options: EditorEditOptions) => void;
                editExpression?: (options: EditorEditOptions) => void;
                editBuffer?: (options: EditorEditOptions) => void;
                generateViewStateId?: (
                    prefix: string,
                    instance: unknown,
                    type: string,
                ) => string;
                getEditStack?: () => Array<{
                    id: string;
                    type: string;
                    z?: string;
                }>;
            };
            nodes?: {
                node?: (id: string) => {
                    id: string;
                    type: string;
                    name?: string;
                    _def?: { color?: string };
                } | null;
                registry?: {
                    getNodeDefinitions?: (opts: {
                        configOnly: boolean;
                        filter?: (def: {
                            type: string;
                            set: {
                                module: string;
                                id: string;
                                enabled?: boolean;
                            };
                        }) => boolean;
                    }) => Array<{
                        type: string;
                        set: { module: string; id: string; enabled?: boolean };
                    }>;
                };
            };
            tray?: {
                hide?: () => void;
                show?: () => void;
            };
            view?: {
                selectNodes?: (opts: {
                    single?: boolean;
                    filter?: (node: { id: string; type: string }) => boolean;
                    selected?: string[];
                    onselect: (selection: { id: string }) => void;
                    oncancel: () => void;
                }) => void;
            };
        };
    }
}

/** Read context settings from window.RED.settings (matching Node-RED runtime). */
function getContextSettings(): NRSettings['context'] | undefined {
    return window.RED?.settings?.context;
}

/**
 * Parses a context key value like "#:(store)::key" into store and key parts.
 * Matches Node-RED's RED.utils.parseContextKey behavior.
 */
function parseContextKey(
    value: string,
    defaultStore?: string,
): { store: string; key: string } {
    const match = /^#:\(([^)]+)\)::(.*)$/.exec(value);
    if (match) {
        return { store: match[1], key: match[2] };
    }
    return { store: defaultStore || '', key: value };
}

/**
 * Basic property expression validation.
 * Simplified version of Node-RED's RED.utils.validatePropertyExpression.
 */
function validatePropertyExpression(expr: string): boolean | string {
    if (expr.length === 0) return true;
    if (/^\.|\.$/.test(expr)) return 'Invalid property expression';
    if (/\.\./.test(expr)) return 'Invalid property expression';
    const openBrackets = (expr.match(/\[/g) || []).length;
    const closeBrackets = (expr.match(/\]/g) || []).length;
    if (openBrackets !== closeBrackets) return 'Invalid property expression';
    return true;
}

export class NRTypedInput extends LitElement {
    /**
     * Set global settings for all NRTypedInput instances.
     * Writes to window.RED.settings, matching Node-RED's RED.settings pattern.
     *
     * @example
     * NRTypedInput.setSettings({
     *   context: { stores: ['default', 'memory'], default: 'default' }
     * });
     */
    static setSettings(settings: NRSettings) {
        if (!window.RED) window.RED = {};
        window.RED.settings = settings;
    }

    @property({ type: Array }) types: (string | TypedInputType)[] = [
        'str',
        'num',
        'bool',
        'json',
    ];

    @property({ type: String }) value = '';
    @property({ type: String }) type = 'str';
    @property({ type: String }) placeholder = '';
    @property({ type: Boolean }) disabled = false;

    @state() private _currentType: TypedInputType | null = null;
    private _typeMap: Record<string, TypedInputType> = {};
    @state() private _optionValue: string = '';
    @state() private _errorMessage: string = '';
    @state() private _parsedKey: string = '';
    @state() private _acResults: AutoCompleteOption[] = [];
    @state() private _credEditing = false;
    @state() private _passwordVisible = false;

    @query('vaadin-combo-box') private _comboBox?: ComboBox;

    private _oldValues: Record<string, string> = {};
    private _typeList: TypedInputType[] = [];
    private _acSearchFn:
        | ((
              value: string,
          ) => AutoCompleteOption[] | Promise<AutoCompleteOption[]>)
        | null = null;

    private _acDebounceTimer: number | null = null;
    private _comboInitialized = false;
    private _valueFromCombo = false;

    /** Returns true if the icon string is inline SVG. */
    private static _isSvgIcon(icon?: string): boolean {
        return !!icon && icon.trimStart().startsWith('<svg');
    }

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

        .typed-input-container {
            display: flex;
            align-items: stretch;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
            background: var(--nrwc-input-background, #fff);
            position: relative;
            min-height: 34px;
            overflow: hidden;
            width: 100%;
            box-sizing: border-box;
        }

        .typed-input-container.error {
            border-color: var(--nrwc-border-color-error, rgb(214, 97, 95));
        }

        .typed-input-container.disabled {
            background: var(--nrwc-input-background-disabled, #f5f5f5);
            cursor: not-allowed;
        }

        .type-select {
            display: inline-flex;
            align-items: center;
            padding: 0 3px;
            background: var(--nrwc-background-subtle, #f7f7f7);
            cursor: pointer;
            white-space: nowrap;
        }

        .type-select-wrapper {
            position: relative;
            display: inline-flex;
            flex: 0 0 auto;
        }

        .context-label {
            position: absolute;
            bottom: 1px;
            left: -2px;
            transform: translateX(-100%);
            font-size: 0.7em;
            opacity: 0.8;
            color: var(--nrwc-text-color-secondary, #888);
            pointer-events: none;
        }

        .type-select:hover:not(.disabled) {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        .type-select.disabled {
            cursor: default;
        }

        /* Constrain ha-ws-select when used as type selector */
        ha-ws-select.type-select {
            flex: 0 0 auto;
        }

        .type-label {
            margin-right: 4px;
        }

        .type-icon {
            margin-right: 4px;
            width: 13px;
            min-width: 13px;
        }

        .input-wrapper {
            display: flex;
            flex: 1;
            align-items: center;
            min-width: 0;
            border-left: 1px solid var(--nrwc-border-color, #ccc);
        }

        input {
            flex: 1;
            border: none;
            outline: none;
            padding: 6px 8px;
            font-family: inherit;
            font-size: inherit;
            background: transparent;
            min-width: 0;
        }

        input:disabled {
            cursor: not-allowed;
        }

        .value-label-container {
            flex: 1;
            padding: 6px 8px;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
        }

        /* Credential type: masked display for __PWRD__ */
        .cred-masked {
            display: flex;
            flex: 1;
            align-items: center;
            padding: 6px 8px;
            border-left: 1px solid var(--nrwc-border-color, #ccc);
            font-size: 10px;
            color: var(--nrwc-text-color-secondary, #888);
            letter-spacing: 2px;
            background: var(--nrwc-input-background, #fff);
        }

        .cred-buttons {
            display: flex;
            align-items: center;
            gap: 2px;
            padding: 0 4px;
            border-left: 1px solid var(--nrwc-border-color, #ccc);
        }

        .cred-btn {
            padding: 4px 6px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            background: var(--nrwc-background-subtle, #f7f7f7);
            cursor: pointer;
            border-radius: 3px;
            font-size: 12px;
            line-height: 1;
            display: flex;
            align-items: center;
            color: inherit;
        }

        .cred-btn:hover {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        .cred-btn:disabled {
            cursor: not-allowed;
            opacity: 0.5;
        }

        /* Node type inline label */
        .node-value-label {
            display: flex;
            flex: 1;
            align-items: center;
            padding: 2px 8px;
            border-left: 1px solid var(--nrwc-border-color, #ccc);
            min-width: 0;
            overflow: hidden;
        }

        .node-swatch {
            width: 22px;
            height: 22px;
            border-radius: 3px;
            border: 1px solid rgba(0, 0, 0, 0.1);
            margin-right: 6px;
            flex-shrink: 0;
        }

        .node-name {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            line-height: 32px;
        }

        .option-select {
            display: inline-flex;
            align-items: center;
            padding: 0;
            cursor: pointer;
        }

        .expand-button {
            padding: 6px 8px;
            border: none;
            border-left: 1px solid var(--nrwc-border-color, #ccc);
            background: transparent;
            cursor: pointer;
            display: flex;
            align-items: center;
            color: var(--nrwc-text-color-secondary, #888);
            font-size: 14px;
        }

        .expand-button:hover {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        .expand-button:disabled {
            cursor: not-allowed;
            opacity: 0.5;
        }

        /* Multi-select (vaadin-multi-select-combo-box) */
        vaadin-multi-select-combo-box.multi-select {
            flex: 1;
            min-width: 0;
            border-left: 1px solid var(--nrwc-border-color, #ccc);
            --vaadin-field-default-width: auto;
            --vaadin-input-field-border-radius: 0;
            --_input-container-radius: 0;
            --vaadin-input-field-value-font-size: inherit;
        }

        vaadin-multi-select-combo-box.multi-select::part(input-field) {
            background: transparent;
            border: none;
            border-radius: 0;
            box-shadow: none;
            min-height: 34px;
            padding: 2px 4px;
            align-items: center;
        }

        vaadin-multi-select-combo-box.multi-select::part(input-field)::before {
            display: none !important;
            content: none !important;
        }

        vaadin-multi-select-combo-box.multi-select::part(toggle-button) {
            display: none;
        }

        /* Vaadin select-arrow base styling */
        ha-ws-select-arrow,
        ha-ws-select {
            --vaadin-field-default-width: auto;
            --vaadin-input-field-border-radius: 0;
            --_input-container-radius: 0;
            --vaadin-input-field-value-font-size: inherit;
            --_toggle-button-size: 20px;
        }

        /* Hide empty label and error slots */
        ha-ws-select-arrow [slot='label'],
        ha-ws-select-arrow [slot='error-message'],
        ha-ws-select-arrow [slot='sr-label'],
        ha-ws-select [slot='label'],
        ha-ws-select [slot='error-message'],
        ha-ws-select [slot='sr-label'] {
            display: none !important;
        }

        /* Shadow part styling */
        ha-ws-select-arrow::part(input-field),
        ha-ws-select::part(input-field) {
            background: transparent;
            border: none;
            border-radius: 0;
            box-shadow: none;
            min-height: 34px;
            width: auto;
            padding: 0;
        }

        /* Kill Vaadin's ::before pseudo-element */
        ha-ws-select-arrow::part(input-field)::before,
        ha-ws-select::part(input-field)::before {
            display: none !important;
            content: none !important;
        }

        /* Type selector: size to content */
        ha-ws-select.type-select::part(input-field) {
            min-width: auto;
            padding-inline-start: 0;
            gap: 0;
        }

        ha-ws-select.type-select::part(value-button) {
            padding: 0 2px 0 6px;
            padding-inline-start: 6px;
            white-space: nowrap;
            margin: 0;
            margin-inline-start: 0;
        }

        ha-ws-select.type-select::part(toggle-button) {
            padding: 0 4px 0 0;
            margin: 0;
            margin-inline-start: 0;
            width: auto;
            min-width: auto;
        }

        ha-ws-select-arrow::part(value-button),
        ha-ws-select::part(value-button) {
            padding: 0 8px;
            min-height: 34px;
            font-family: inherit;
            font-size: inherit;
            color: inherit;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            white-space: nowrap;
            min-width: 40px;
            background: transparent;
            border: none;
        }

        ha-ws-select-arrow::part(toggle-button),
        ha-ws-select::part(toggle-button) {
            display: flex;
            align-items: center;
            justify-content: center;
        }

        /* Option select variant - separator on the left */
        ha-ws-select-arrow.option-select,
        ha-ws-select.option-select {
            border-left: 1px solid var(--nrwc-border-color, #ccc);
            flex: 0 0 auto;
        }

        ha-ws-select-arrow.option-select.full-width,
        ha-ws-select.option-select.full-width {
            flex: 1 1 auto;
        }

        ha-ws-select-arrow.option-select::part(input-field),
        ha-ws-select.option-select::part(input-field) {
            background: var(--nrwc-background-subtle, #f7f7f7);
            padding-left: 8px;
            padding-inline-start: 8px;
            display: flex;
            width: auto;
        }

        ha-ws-select-arrow.option-select::part(value-button),
        ha-ws-select.option-select::part(value-button) {
            flex: 1;
        }

        ha-ws-select-arrow.option-select::part(toggle-button),
        ha-ws-select.option-select::part(toggle-button) {
            margin-inline-start: auto;
        }

        ha-ws-select.option-select::part(value-button) {
            padding: 0 6px;
            min-width: auto;
        }

        /* Type select styling */
        ha-ws-select.type-select {
            background: var(--nrwc-background-subtle, #f7f7f7);
        }

        ha-ws-select.type-select::part(input-field) {
            background: var(--nrwc-background-subtle, #f7f7f7);
        }

        /* Hover states */
        ha-ws-select-arrow::part(value-button):hover,
        ha-ws-select::part(value-button):hover {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        ha-ws-select-arrow::part(input-field):hover,
        ha-ws-select::part(input-field):hover {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        .error-tooltip {
            position: absolute;
            bottom: 100%;
            left: 0;
            background: var(--nrwc-border-color-error, #df2935);
            color: white;
            padding: 4px 8px;
            border-radius: 3px;
            font-size: 12px;
            white-space: nowrap;
            margin-bottom: 4px;
            z-index: 1001;
        }

        /* ===== Autocomplete (vaadin-combo-box) ===== */
        vaadin-combo-box.ac-input {
            flex: 1;
            min-width: 0;
            border-left: 1px solid var(--nrwc-border-color, #ccc);
            --vaadin-field-default-width: auto;
            --vaadin-input-field-border-radius: 0;
            --_input-container-radius: 0;
            --vaadin-input-field-value-font-size: inherit;
        }

        vaadin-combo-box.ac-input::part(input-field) {
            background: transparent;
            border: none;
            border-radius: 0;
            box-shadow: none;
            min-height: 34px;
            padding: 0;
        }

        vaadin-combo-box.ac-input::part(input-field)::before {
            display: none !important;
            content: none !important;
        }

        vaadin-combo-box.ac-input::part(toggle-button) {
            display: none;
        }

        vaadin-combo-box.ac-input::part(clear-button) {
            display: none;
        }

        vaadin-combo-box.ac-input input {
            padding: 6px 8px;
            font-family: inherit;
            font-size: inherit;
        }
    `;

    // Default type definitions
    private static DEFAULT_TYPES: Record<string, TypedInputType> = {
        msg: {
            value: 'msg',
            label: 'msg.',
            autoComplete: (val: string): AutoCompleteOption[] => {
                const completions: { value: string; source?: string[] }[] = [
                    { value: 'payload' },
                    { value: 'topic', source: ['mqtt', 'inject', 'rbe'] },
                    { value: 'action' },
                    { value: 'complete' },
                    { value: 'contentType' },
                    {
                        value: 'cookies',
                        source: ['http request', 'http response'],
                    },
                    { value: 'correlationData' },
                    { value: 'data' },
                    { value: 'delay', source: ['delay', 'trigger'] },
                    { value: 'encoding' },
                    { value: 'error' },
                    { value: 'error.message' },
                    { value: 'error.source' },
                    { value: 'error.source.id' },
                    { value: 'error.source.type' },
                    { value: 'error.source.name' },
                    { value: 'filename', source: ['file'] },
                    { value: 'flush' },
                    { value: 'followRedirects', source: ['http request'] },
                    { value: 'headers', source: ['http in', 'http request'] },
                    { value: 'host' },
                    { value: 'ip', source: ['http in'] },
                    { value: 'kill', source: ['exec'] },
                    { value: 'messageExpiryInterval' },
                    { value: 'method', source: ['http in'] },
                    { value: 'options' },
                    { value: 'parts', source: ['split', 'join'] },
                    { value: 'pid', source: ['exec'] },
                    { value: 'port' },
                    { value: 'qos', source: ['mqtt'] },
                    { value: 'rate', source: ['delay'] },
                    { value: 'rejectUnauthorized', source: ['http request'] },
                    { value: 'req', source: ['http in'] },
                    { value: 'req.body', source: ['http in'] },
                    { value: 'req.headers', source: ['http in'] },
                    { value: 'req.query', source: ['http in'] },
                    { value: 'req.params', source: ['http in'] },
                    { value: 'req.cookies', source: ['http in'] },
                    { value: 'req.files', source: ['http in'] },
                    { value: 'requestTimeout', source: ['http request'] },
                    { value: 'reset', source: ['delay', 'trigger', 'rbe'] },
                    { value: 'responseCookies', source: ['http request'] },
                    { value: 'responseTopic' },
                    { value: 'responseUrl', source: ['http request'] },
                    { value: 'restartTimeout', source: ['delay'] },
                    { value: 'retain', source: ['mqtt'] },
                    { value: 'schema' },
                    { value: 'select' },
                    {
                        value: 'statusCode',
                        source: ['http in', 'http request'],
                    },
                    { value: 'status' },
                    { value: 'status.text' },
                    { value: 'status.source' },
                    { value: 'status.source.type' },
                    { value: 'status.source.id' },
                    { value: 'status.source.name' },
                    { value: 'target' },
                    { value: 'template', source: ['template'] },
                    { value: 'toFront' },
                    { value: 'url', source: ['http request'] },
                    { value: 'userProperties' },
                    { value: '_session', source: ['websocket'] },
                ];
                const search = val.toLowerCase();
                return completions
                    .filter((c) => c.value.toLowerCase().includes(search))
                    .map((c) => {
                        const idx = c.value.toLowerCase().indexOf(search);
                        return {
                            value: c.value,
                            label: c.value,
                            source: c.source,
                            i: idx > -1 ? idx : 999,
                        };
                    })
                    .sort((a, b) => (a.i ?? 999) - (b.i ?? 999));
            },
            validate: (v: string) => validatePropertyExpression(v),
        },
        flow: {
            value: 'flow',
            label: 'flow.',
            hasValue: true,
            options: [],
            parse: (value: string, option?: string) => {
                const parts = parseContextKey(value, option);
                return { value: parts.key, option: parts.store };
            },
            export: (value: string, option?: string) => {
                if (!option) return value;
                const defaultStore = getContextSettings()?.default;
                if (defaultStore && option === defaultStore) return value;
                return `#:(${option})::${value}`;
            },
            validate: (v: string) => validatePropertyExpression(v),
        },
        global: {
            value: 'global',
            label: 'global.',
            hasValue: true,
            options: [],
            parse: (value: string, option?: string) => {
                const parts = parseContextKey(value, option);
                return { value: parts.key, option: parts.store };
            },
            export: (value: string, option?: string) => {
                if (!option) return value;
                const defaultStore = getContextSettings()?.default;
                if (defaultStore && option === defaultStore) return value;
                return `#:(${option})::${value}`;
            },
            validate: (v: string) => validatePropertyExpression(v),
        },
        str: { value: 'str', label: 'string', icon: 'fa fa-font' },
        num: {
            value: 'num',
            label: 'number',
            icon: 'fa fa-hashtag',
            validate: (v: string) => !isNaN(Number(v)) || 'Invalid number',
        },
        bool: {
            value: 'bool',
            label: 'boolean',
            icon: 'fa fa-circle-o',
            options: [
                { value: 'true', label: 'true' },
                { value: 'false', label: 'false' },
            ],
            hasValue: false,
        },
        json: {
            value: 'json',
            label: 'JSON',
            icon: 'fa fa-code',
            validate: (v: string) => {
                try {
                    JSON.parse(v);
                    return true;
                } catch (_e) {
                    return 'Invalid JSON';
                }
            },
            expand: function (this: { value(v?: string): string | void }) {
                const valueFn = this.value.bind(this);
                const current = valueFn() as string;
                let pretty = current;
                try {
                    pretty = JSON.stringify(JSON.parse(current), null, 4);
                } catch (_e) {
                    /* not valid JSON yet */
                }
                if (window.RED?.editor?.editJSON) {
                    window.RED.editor.editJSON({
                        value: pretty,
                        stateId: window.RED.editor.generateViewStateId?.(
                            'typedInput',
                            this,
                            'json',
                        ),
                        focus: true,
                        complete(v: string) {
                            let compact = v;
                            try {
                                compact = JSON.stringify(JSON.parse(v));
                            } catch (_e) {
                                /* keep as-is */
                            }
                            valueFn(compact);
                        },
                    });
                }
            },
        },
        re: {
            value: 're',
            label: 'regular expression',
            icon: 'fa fa-asterisk',
        },
        date: {
            value: 'date',
            label: 'timestamp',
            icon: 'fa fa-clock-o',
            hasValue: false,
            options: [
                { value: 'ms', label: 'milliseconds since epoch' },
                { value: 'iso', label: 'ISO 8601' },
                { value: 'object', label: 'JavaScript Date Object' },
            ],
        },
        jsonata: {
            value: 'jsonata',
            label: 'expression',
            icon: 'fa fa-code',
            validate: (v: string) => {
                // Basic JSONata validation: check balanced brackets/parens/quotes
                try {
                    let depth = 0;
                    let inStr: string | false = false;
                    for (let i = 0; i < v.length; i++) {
                        const ch = v[i];
                        if (inStr) {
                            if (ch === '\\') {
                                i++;
                                continue;
                            }
                            if (ch === inStr) inStr = false;
                            continue;
                        }
                        if (ch === '"' || ch === "'") {
                            inStr = ch;
                            continue;
                        }
                        if (ch === '(' || ch === '[' || ch === '{') depth++;
                        if (ch === ')' || ch === ']' || ch === '}') depth--;
                        if (depth < 0) return 'Invalid expression';
                    }
                    if (inStr) return 'Unterminated string';
                    if (depth !== 0) return 'Unbalanced brackets';
                    return true;
                } catch (_e) {
                    return 'Invalid expression';
                }
            },
            expand: function (this: { value(v?: string): string | void }) {
                const valueFn = this.value.bind(this);
                const current = valueFn() as string;
                // JSONata stores \n as \t in the compact form
                const expanded = current.replace(/\t/g, '\n');
                if (window.RED?.editor?.editExpression) {
                    window.RED.editor.editExpression({
                        value: expanded,
                        stateId: window.RED.editor.generateViewStateId?.(
                            'typedInput',
                            this,
                            'jsonata',
                        ),
                        focus: true,
                        complete(v: string) {
                            valueFn(v.replace(/\n/g, '\t'));
                        },
                    });
                }
            },
        },
        bin: {
            value: 'bin',
            label: 'buffer',
            icon: 'fa fa-file-o',
            expand: function (this: { value(v?: string): string | void }) {
                const valueFn = this.value.bind(this);
                const current = valueFn() as string;
                if (window.RED?.editor?.editBuffer) {
                    window.RED.editor.editBuffer({
                        value: current,
                        stateId: window.RED.editor.generateViewStateId?.(
                            'typedInput',
                            this,
                            'bin',
                        ),
                        focus: true,
                        complete(v: string) {
                            valueFn(v);
                        },
                    });
                }
            },
        },
        env: {
            value: 'env',
            label: 'env variable',
            icon: 'fa fa-database',
            autoComplete: (val: string): AutoCompleteOption[] => {
                const envVars = window.RED?.utils?.getEnvVars?.() ?? [];
                // Handle ${...} wrapper: strip prefix for search, wrap results back
                let searchVal = val;
                let prefix = '';
                let suffix = '';
                const dollarMatch = /^\$\{(.*)$/.exec(val);
                if (dollarMatch) {
                    searchVal = dollarMatch[1].replace(/\}$/, '');
                    prefix = '${';
                    suffix = '}';
                }
                const search = searchVal.toLowerCase();
                return envVars
                    .filter((v: string) => v.toLowerCase().includes(search))
                    .map((v: string) => {
                        const idx = v.toLowerCase().indexOf(search);
                        return {
                            value: prefix ? `${prefix}${v}${suffix}` : v,
                            label: prefix ? `${prefix}${v}${suffix}` : v,
                            i: idx > -1 ? idx : 999,
                        };
                    })
                    .sort((a, b) => (a.i ?? 999) - (b.i ?? 999));
            },
        },
        cred: {
            value: 'cred',
            label: 'credential',
            icon: 'fa fa-lock',
            inputType: 'password',
        },
        node: {
            value: 'node',
            label: 'node',
            icon: 'fa fa-crosshairs',
            expand: function (this: { value(v?: string): string | void }) {
                const valueFn = this.value.bind(this);
                if (window.RED?.view?.selectNodes) {
                    window.RED.tray?.hide?.();
                    window.RED.view.selectNodes({
                        single: true,
                        selected: [valueFn() as string],
                        onselect(selection: { id: string }) {
                            valueFn(selection.id);
                            window.RED?.tray?.show?.();
                        },
                        oncancel() {
                            window.RED?.tray?.show?.();
                        },
                    });
                }
            },
        },
        'conf-types': {
            value: 'conf-types',
            label: 'config',
            icon: 'fa fa-cog',
            hasValue: false,
            options: (): TypedInputOption[] => {
                const getDefs = window.RED?.nodes?.registry?.getNodeDefinitions;
                if (!getDefs) return [];
                return getDefs({
                    configOnly: true,
                    filter: (def) => def.type !== 'global-config',
                }).map((def) => ({
                    value: def.type,
                    label: def.type,
                    title: def.set.id,
                    module: def.set.module,
                    enabled: def.set.enabled,
                    local: !def.set.module || def.set.module === 'node-red',
                }));
            },
            valueLabel: (container: HTMLElement, value: string) => {
                container.innerHTML = '';
                const wrapper = document.createElement('div');
                wrapper.style.display = 'flex';
                wrapper.style.flexDirection = 'column';
                wrapper.style.lineHeight = '1.2';
                const nameEl = document.createElement('span');
                nameEl.textContent = value;
                wrapper.appendChild(nameEl);
                // Look up module name from registry
                const getDefs = window.RED?.nodes?.registry?.getNodeDefinitions;
                if (getDefs) {
                    const defs = getDefs({
                        configOnly: true,
                        filter: (def) => def.type === value,
                    });
                    if (defs.length > 0 && defs[0].set.module) {
                        const modEl = document.createElement('span');
                        modEl.textContent = defs[0].set.module;
                        modEl.style.fontSize = '10px';
                        modEl.style.color = '#999';
                        wrapper.appendChild(modEl);
                    }
                }
                container.appendChild(wrapper);
            },
        },
    };

    private _faStylesInjected = false;

    connectedCallback() {
        super.connectedCallback();
        this._initializeTypes();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        if (this._acDebounceTimer) {
            clearTimeout(this._acDebounceTimer);
        }
    }

    protected firstUpdated(_changedProperties: PropertyValues) {
        super.firstUpdated(_changedProperties);
        this._injectFAStyles();
        // Run validation on initial render so pre-set invalid values show errors
        this._validate();
    }

    protected updated(changedProperties: PropertyValues) {
        super.updated(changedProperties);
        // Sync the combo-box value imperatively on first render, type change,
        // or external value change.  We must NOT sync when the value change came
        // from the combo-box itself (user typing) because the .value setter
        // re-resolves against items, causing a clearing loop.
        if (this._comboBox) {
            const needsInit =
                !this._comboInitialized || changedProperties.has('type');
            const externalValueChange =
                changedProperties.has('value') && !this._valueFromCombo;
            if (needsInit || externalValueChange) {
                const displayVal = this._currentType?.parse
                    ? this._parsedKey
                    : this.value;
                this._comboBox.value = displayVal;
                this._comboInitialized = true;
            }
            this._valueFromCombo = false;
        } else {
            this._comboInitialized = false;
            this._valueFromCombo = false;
        }
        // Populate valueLabel container if the type defines one
        if (this._currentType?.valueLabel) {
            const container = this.shadowRoot?.getElementById('value-label');
            if (container) {
                this._currentType.valueLabel(container, this.value);
            }
        }
    }

    /**
     * Injects Font Awesome stylesheets from the document head into this
     * component's shadow root so FA icons (e.g. the expand button) render.
     */
    private _injectFAStyles() {
        const shadowRoot = this.shadowRoot;
        if (this._faStylesInjected || !shadowRoot) return;
        this._faStylesInjected = true;
        const headNodes = document.querySelectorAll(
            'head link[rel="stylesheet"], head style',
        );
        headNodes.forEach((node) => {
            if (node.tagName === 'LINK') {
                const href = (node as HTMLLinkElement).href;
                if (href) {
                    const style = document.createElement('style');
                    style.setAttribute('data-fa-styles', '');
                    style.textContent = `@import url("${href}");`;
                    shadowRoot.appendChild(style);
                }
            } else {
                const clone = node.cloneNode(true) as HTMLElement;
                clone.setAttribute('data-fa-styles', '');
                shadowRoot.appendChild(clone);
            }
        });
    }

    /**
     * Handles the expand button click. Calls the type's expand function with
     * a `this` context that provides a `value()` getter/setter for the text
     * input, matching Node-RED's TypedInput API:
     *   this.value()      — returns the current value
     *   this.value(newVal) — sets the value and emits change event
     */
    private _handleExpand() {
        const expand = this._currentType?.expand;
        if (!expand || this.disabled) return;

        const context = {
            value: (...args: [string?]): string | void => {
                if (args.length > 0) {
                    this.value = args[0] as string;
                    this._validate();
                    this.requestUpdate();
                    this._emitChange();
                    return;
                }
                return this.value;
            },
        };

        if (typeof expand === 'function') {
            expand.call(context);
        } else if (expand.content) {
            expand.content(this as unknown as HTMLElement);
        }
    }

    private _startCredEdit() {
        this._credEditing = true;
        this._passwordVisible = false;
        this.value = '';
        this._emitChange();
    }

    private _cancelCredEdit() {
        this._credEditing = false;
        this._passwordVisible = false;
        this.value = '__PWRD__';
        this._emitChange();
    }

    private _togglePasswordVisibility() {
        this._passwordVisible = !this._passwordVisible;
    }

    private _initializeTypes() {
        this._typeList = this.types.map((t) => {
            if (typeof t === 'string') {
                return NRTypedInput.DEFAULT_TYPES[t] || { value: t, label: t };
            }
            return t;
        });

        this._typeMap = {};
        this._typeList.forEach((t) => {
            this._typeMap[t.value] = t;
        });

        // Inject context store options and autoComplete into flow/global types
        const ctx = getContextSettings();
        for (const key of ['flow', 'global']) {
            if (this._typeMap[key]) {
                const updates: Partial<TypedInputType> = {};
                // Store dropdown: only when >= 2 stores
                if (ctx && ctx.stores.length >= 2) {
                    const defaultStore = ctx.default;
                    updates.options = [...ctx.stores]
                        .sort((a, b) => {
                            if (a === defaultStore) return -1;
                            if (b === defaultStore) return 1;
                            return a.localeCompare(b);
                        })
                        .map((store) => ({
                            value: store,
                            label: store,
                            icon: 'fa fa-database',
                        }));
                }
                // Context autoComplete if RED.utils.getContextKeys is available
                if (window.RED?.utils?.getContextKeys) {
                    updates.autoComplete = this._createContextAutoComplete(key);
                }
                if (Object.keys(updates).length > 0) {
                    const updated = { ...this._typeMap[key], ...updates };
                    this._typeMap[key] = updated;
                    const idx = this._typeList.findIndex(
                        (t) => t.value === key,
                    );
                    if (idx >= 0) this._typeList[idx] = updated;
                }
            }
        }

        if (!this._currentType || !this._typeMap[this.type]) {
            const initialType = this._typeMap[this.type] || this._typeList[0];
            if (initialType) {
                this.type = initialType.value;
                this._currentType = initialType;
            }
        } else {
            this._currentType = this._typeMap[this.type];
        }

        // For option-only types (hasValue === false), ensure value matches a valid option
        if (
            this._currentType?.hasValue === false &&
            this._currentType.options
        ) {
            const opts =
                typeof this._currentType.options === 'function'
                    ? this._currentType.options()
                    : this._currentType.options;
            if (opts.length > 0) {
                const values = opts.map((o) =>
                    typeof o === 'string' ? o : o.value,
                );
                if (!values.includes(this.value)) {
                    this.value = values[0];
                }
            }
        }

        this._resolveAutoComplete();
    }

    /**
     * Creates a context autocomplete search function for flow/global types.
     * Matches Node-RED's contextAutoComplete pattern: queries RED.utils.getContextKeys
     * for known context keys in the given scope and currently selected store.
     */
    private _createContextAutoComplete(
        scope: string,
    ): (value: string) => Promise<AutoCompleteOption[]> {
        return async (val: string): Promise<AutoCompleteOption[]> => {
            const store =
                this._optionValue || getContextSettings()?.default || 'default';
            const getKeys = window.RED?.utils?.getContextKeys;
            if (!getKeys) return [];
            try {
                const keys = await getKeys(scope, store, val);
                const search = val.toLowerCase();
                return keys
                    .filter((k) => k.toLowerCase().includes(search))
                    .map((k) => {
                        const idx = k.toLowerCase().indexOf(search);
                        return { value: k, label: k, i: idx > -1 ? idx : 999 };
                    })
                    .sort((a, b) => (a.i ?? 999) - (b.i ?? 999));
            } catch {
                return [];
            }
        };
    }

    /**
     * Resolves the autocomplete search function for the current type.
     */
    private _resolveAutoComplete() {
        this._acSearchFn = null;
        this._acResults = [];
        this._comboInitialized = false;
        if (this._currentType?.autoComplete) {
            const ac = this._currentType.autoComplete;
            if (ac.length === 0) {
                this._acSearchFn = (
                    ac as () => (
                        value: string,
                    ) => AutoCompleteOption[] | Promise<AutoCompleteOption[]>
                )();
            } else {
                this._acSearchFn = ac as (
                    value: string,
                ) => AutoCompleteOption[] | Promise<AutoCompleteOption[]>;
            }
            // Pre-populate results so the dropdown has items on first open
            this._triggerAutoComplete(this.value || '');
        }
    }

    willUpdate(changedProperties: PropertyValues) {
        if (changedProperties.has('types')) {
            this._initializeTypes();
        }
        if (changedProperties.has('type')) {
            // If value is also changing in this same update cycle, pass it so
            // _handleTypeChange can preserve it instead of restoring an old/default value.
            this._handleTypeChange(
                changedProperties.has('value') ? this.value : undefined,
            );
        }
        // Parse value for context types (flow/global) to extract store and key
        if (
            (changedProperties.has('value') || changedProperties.has('type')) &&
            this._currentType?.parse
        ) {
            const parsed = this._currentType.parse(
                this.value,
                this._optionValue,
            );
            this._parsedKey = parsed.value;
            if (parsed.option !== undefined) {
                this._optionValue = parsed.option;
            }
            // Default to first available store if parsed option is empty
            if (!this._optionValue && this._currentType.options) {
                const opts =
                    typeof this._currentType.options === 'function'
                        ? this._currentType.options()
                        : this._currentType.options;
                if (opts.length > 0) {
                    const first = opts[0];
                    this._optionValue =
                        typeof first === 'string' ? first : first.value;
                }
            }
        }
    }

    private _handleTypeChange(externalValue?: string) {
        const newType = this._typeMap[this.type];
        if (!newType || newType === this._currentType) return;

        const previousType = this._currentType;
        const previousValue = this.value;

        // Store old value
        if (previousType) {
            if (previousType.options && previousType.hasValue !== true) {
                this._oldValues[previousType.value] = previousValue;
            } else if (previousType.hasValue === false) {
                this._oldValues[previousType.value] = previousValue;
            } else {
                this._oldValues._ = previousValue;
            }
        }

        this._currentType = newType;

        // Reset cred editing state when switching types
        this._credEditing = false;
        this._passwordVisible = false;

        // If the parent set both type and value in the same update cycle,
        // keep the externally-provided value instead of restoring/defaulting.
        if (externalValue !== undefined) {
            this.value = externalValue;
        } else if (newType.options && newType.hasValue !== true) {
            if (this._oldValues[newType.value]) {
                this.value = this._oldValues[newType.value];
            } else if (newType.default) {
                this.value = Array.isArray(newType.default)
                    ? newType.default.join(',')
                    : newType.default;
            } else if (newType.options) {
                const opts =
                    typeof newType.options === 'function'
                        ? newType.options()
                        : newType.options;
                const firstOpt = opts[0];
                this.value =
                    typeof firstOpt === 'string'
                        ? firstOpt
                        : firstOpt?.value || '';
            }
        } else if (newType.hasValue === false) {
            if (this._oldValues[newType.value]) {
                this.value = this._oldValues[newType.value];
            } else {
                this.value = Array.isArray(newType.default)
                    ? newType.default.join(',')
                    : newType.default || '';
            }
        } else {
            const defaultVal = Array.isArray(newType.default)
                ? newType.default.join(',')
                : newType.default;
            this.value = this._oldValues._ || defaultVal || '';
        }

        // Set initial option value
        if (newType.options && newType.hasValue !== false) {
            const opts =
                typeof newType.options === 'function'
                    ? newType.options()
                    : newType.options;
            const firstOpt = opts[0];
            this._optionValue =
                typeof firstOpt === 'string' ? firstOpt : firstOpt?.value || '';
        }

        this._validate();
        this._emitChange();

        this._resolveAutoComplete();
    }

    private _handleInputChange(e: Event) {
        const target = e.target as HTMLInputElement;
        if (this._currentType?.parse) {
            this._parsedKey = target.value;
            this.value = this._currentType.export
                ? this._currentType.export(target.value, this._optionValue)
                : target.value;
        } else {
            this.value = target.value;
        }
        this._validate();
        this._emitChange();
    }

    private _handleTypeSelectChange(e: CustomEvent) {
        const select = e.target as HTMLElement & { value?: string };
        if (select.value) {
            this.type = select.value;
            this.requestUpdate();
        }
    }

    private _handleOptionSelectChange(e: CustomEvent) {
        const select = e.target as HTMLElement & { value?: string };
        if (select.value) {
            if (this._currentType?.hasValue === false) {
                this.value = select.value;
            } else {
                this._optionValue = select.value;
                // Re-export for types with parse/export (e.g., context store change)
                if (this._currentType?.parse && this._currentType?.export) {
                    this.value = this._currentType.export(
                        this._parsedKey,
                        this._optionValue,
                    );
                }
            }
            this._emitChange();
        }
    }

    private _validate(): boolean {
        if (!this._currentType?.validate) {
            this._errorMessage = '';
            return true;
        }

        const validate = this._currentType.validate;
        let valid: boolean | string;

        if (typeof validate === 'function') {
            valid = validate(this.value, {});
        } else {
            // RegExp
            valid = validate.test(this.value);
            if (!valid) {
                valid = 'Invalid format';
            }
        }

        if (typeof valid === 'string') {
            this._errorMessage = valid;
            return false;
        }

        this._errorMessage = valid ? '' : 'Invalid value';
        return valid;
    }

    private _emitChange() {
        this.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { type: this.type, value: this.value },
                bubbles: true,
                composed: true,
            }),
        );
    }

    getValue(): string {
        // For types with parse, this.value is already in exported form
        if (this._currentType?.parse) {
            return this.value;
        }
        if (this._currentType?.export) {
            return this._currentType.export(this.value, this._optionValue);
        }
        return this.value;
    }

    setValue(value: string, type?: string) {
        if (type && this._typeMap[type]) {
            this.type = type;
        }
        this.value = value;
        this._validate();
    }

    validate(): boolean {
        return this._validate();
    }

    // ===== Autocomplete (vaadin-combo-box) =====

    /**
     * Handles the combo-box opened-changed event.
     * Triggers autocomplete when the dropdown opens so items are available
     * even if the user hasn't typed anything (e.g. click to open).
     */
    private _handleComboOpenedChanged(e: CustomEvent) {
        if (e.detail.value && this._acSearchFn) {
            const displayVal = this._currentType?.parse
                ? this._parsedKey
                : this.value;
            this._triggerAutoComplete(displayVal || '');
        }
    }

    /** Returns true when the combo-box's internal input has focus. */
    private _comboBoxHasFocus(): boolean {
        if (!this._comboBox) return false;
        // Check if the combo-box itself or any element inside its shadow
        // root has focus. Vaadin combo-box hosts the <input> in its shadow DOM.
        const root = this._comboBox.shadowRoot || this._comboBox;
        return (
            this._comboBox.matches(':focus-within') ||
            root.querySelector(':focus') !== null
        );
    }

    private _triggerAutoComplete(searchValue: string) {
        if (!this._acSearchFn) return;
        if (this._acDebounceTimer) {
            clearTimeout(this._acDebounceTimer);
        }
        this._acDebounceTimer = window.setTimeout(async () => {
            if (!this._acSearchFn) return;
            try {
                const results = await this._acSearchFn(searchValue);
                this._acResults = results;
            } catch (_e) {
                this._acResults = [];
            }
        }, 100);
    }

    /**
     * Handles the combo-box filter-changed event.
     * Updates autocomplete results and the component's value as the user types.
     */
    private _handleComboFilter(e: CustomEvent) {
        const filter = (e.detail as { value: string }).value;

        // Ignore programmatic filter clears. The combo-box fires
        // filter-changed('') from _clearFilter whenever .value is set
        // externally (e.g. during init or parent re-render). Only treat
        // an empty filter as user input when the combo-box has focus.
        if (filter === '' && !this._comboBoxHasFocus()) {
            return;
        }

        this._triggerAutoComplete(filter);
        // Mark this value change as originating from the combo-box so
        // updated() won't re-set _comboBox.value (which causes a clearing loop).
        this._valueFromCombo = true;
        // Update the component value to track typing, same as @input on a plain input
        if (this._currentType?.parse) {
            this._parsedKey = filter;
            this.value = this._currentType.export
                ? this._currentType.export(filter, this._optionValue)
                : filter;
        } else {
            this.value = filter;
        }
        this._validate();
        this._emitChange();
    }

    /**
     * Handles the combo-box selected-item-changed event.
     * Fires when the user picks an item from the dropdown.
     */
    private _handleComboSelectedItemChanged(e: CustomEvent) {
        const item = e.detail.value as { value: string; label: string } | null;
        if (!item) return;
        const newValue = item.value;
        const displayVal = this._currentType?.parse
            ? this._parsedKey
            : this.value;
        if (newValue === displayVal) return;
        this._valueFromCombo = true;
        if (this._currentType?.parse) {
            this._parsedKey = newValue;
            this.value = this._currentType.export
                ? this._currentType.export(newValue, this._optionValue)
                : newValue;
        } else {
            this.value = newValue;
        }
        this._validate();
        this._emitChange();
    }

    /**
     * Handles custom (non-listed) values typed into the combo-box.
     * Fires when the user presses Enter with text that doesn't match any item.
     */
    private _handleComboCustomValue(e: CustomEvent) {
        const customVal = e.detail as string;
        const combo = e.target as ComboBox;
        // Clear the selected item so combo-box keeps the custom text
        combo.selectedItem = null;
        combo.value = customVal;
        this._valueFromCombo = true;
        // Update component state to match
        if (this._currentType?.parse) {
            this._parsedKey = customVal;
            this.value = this._currentType.export
                ? this._currentType.export(customVal, this._optionValue)
                : customVal;
        } else {
            this.value = customVal;
        }
        this._validate();
        this._emitChange();
    }

    private _handleMultiSelectChanged(e: CustomEvent) {
        const combo = e.target as MultiSelectComboBox;
        const items = combo.selectedItems as Array<{
            value: string;
            label: string;
        }>;
        this.value = items.map((i) => i.value).join(',');
        this._emitChange();
    }

    render() {
        const containerClasses = {
            'typed-input-container': true,
            error: !!this._errorMessage,
            disabled: this.disabled,
        };

        const isCred = this._currentType?.value === 'cred';
        const credMasked =
            isCred && this.value === '__PWRD__' && !this._credEditing;
        const isNodeType = this._currentType?.value === 'node';
        const nodeInfo =
            isNodeType && this.value
                ? window.RED?.nodes?.node?.(this.value)
                : null;
        const showNodeLabel = isNodeType && !!nodeInfo;
        const nodeColor = nodeInfo
            ? (window.RED?.utils?.getNodeColor?.(
                  nodeInfo.type,
                  nodeInfo._def,
              ) ?? '#ddd')
            : '#ddd';
        const nodeName = nodeInfo
            ? (window.RED?.utils?.getNodeLabel?.(nodeInfo, nodeInfo.id) ??
              nodeInfo.name ??
              nodeInfo.id)
            : '';
        const showInput =
            this._currentType?.hasValue !== false &&
            !this._currentType?.valueLabel &&
            !credMasked &&
            !showNodeLabel;
        const showValueLabel =
            this._currentType?.valueLabel &&
            this._currentType?.hasValue !== false;
        const showOptionSelect = (() => {
            if (!this._currentType?.options) return false;
            const opts =
                typeof this._currentType.options === 'function'
                    ? this._currentType.options()
                    : this._currentType.options;
            return opts.length > 0;
        })();
        const showTypeSelect = this._typeList.length > 1;

        // Compute context label for flow/global types with multiple stores
        const isContextType =
            this._currentType?.value === 'flow' ||
            this._currentType?.value === 'global';
        const contextStores = getContextSettings();
        const showContextLabel =
            isContextType &&
            contextStores &&
            contextStores.stores.length >= 2 &&
            this._optionValue;

        return html`
            <div class=${classMap(containerClasses)}>
                ${this._errorMessage ? html`<div class="error-tooltip">${this._errorMessage}</div>` : ''}
                ${
                    showTypeSelect
                        ? html`
                              <div class="type-select-wrapper">
                                  <ha-ws-select
                                      class="type-select"
                                      .items=${this._typeList.map((t) => ({
                                          label: t.label,
                                          value: t.value,
                                          icon: t.icon,
                                      }))}
                                      .value=${this.type}
                                      ?disabled=${this.disabled}
                                      @value-changed=${this._handleTypeSelectChange}
                                      arrow-side="left"
                                  >
                                  </ha-ws-select>
                              </div>
                          `
                        : html`
                              <div class="type-select-wrapper">
                                  <div
                                      class="type-select"
                                      title=${this._currentType?.label || ''}
                                  >
                                      ${
                                          NRTypedInput._isSvgIcon(
                                              this._currentType?.icon,
                                          )
                                              ? html`<span class="type-icon"
                                                    >${unsafeHTML(this._currentType?.icon ?? '')}</span
                                                >`
                                              : ''
                                      }
                                      ${
                                          !NRTypedInput._isSvgIcon(
                                              this._currentType?.icon,
                                          ) ||
                                          this._currentType?.showLabel !== false
                                              ? html`<span class="type-label"
                                                    >${this._currentType?.label}</span
                                                >`
                                              : ''
                                      }
                                  </div>
                              </div>
                          `
                }
                ${
                    credMasked
                        ? html`
                              <div class="cred-masked">
                                  <i class="fa fa-asterisk"></i
                                  ><i class="fa fa-asterisk"></i
                                  ><i class="fa fa-asterisk"></i
                                  ><i class="fa fa-asterisk"></i
                                  ><i class="fa fa-asterisk"></i>
                              </div>
                              <div class="cred-buttons">
                                  <button
                                      class="cred-btn"
                                      ?disabled=${this.disabled}
                                      @click=${this._startCredEdit}
                                      title="Edit credential"
                                  >
                                      <i class="fa fa-pencil"></i>
                                  </button>
                              </div>
                          `
                        : ''
                }
                ${
                    showNodeLabel
                        ? html`
                              <div class="node-value-label">
                                  <div
                                      class="node-swatch"
                                      style="background-color: ${nodeColor}"
                                  ></div>
                                  <span class="node-name">${nodeName}</span>
                              </div>
                          `
                        : ''
                }
                ${
                    showInput
                        ? this._acSearchFn
                            ? html`
                                  <vaadin-combo-box
                                      class="ac-input"
                                      allow-custom-value
                                      .filteredItems=${this._acResults.map(
                                          (r) => ({
                                              value: r.value,
                                              label:
                                                  typeof r.label === 'string'
                                                      ? r.label
                                                      : r.value,
                                              source: r.source,
                                          }),
                                      )}
                                      item-label-path="label"
                                      item-value-path="value"
                                      .renderer=${(
                                          root: HTMLElement,
                                          _combo: ComboBox,
                                          model: {
                                              item: {
                                                  value: string;
                                                  label: string;
                                                  source?: string[];
                                              };
                                          },
                                      ) => {
                                          const item = model.item;
                                          root.innerHTML = '';
                                          const wrapper =
                                              document.createElement('div');
                                          wrapper.style.display = 'flex';
                                          wrapper.style.justifyContent =
                                              'space-between';
                                          wrapper.style.alignItems = 'center';
                                          wrapper.style.width = '100%';
                                          wrapper.style.gap = '8px';
                                          const name =
                                              document.createElement('span');
                                          name.textContent = item.label;
                                          wrapper.appendChild(name);
                                          if (
                                              item.source &&
                                              item.source.length > 0
                                          ) {
                                              const src =
                                                  document.createElement(
                                                      'span',
                                                  );
                                              src.textContent =
                                                  item.source.join(', ');
                                              src.style.fontSize = '11px';
                                              src.style.color = '#999';
                                              src.style.fontStyle = 'italic';
                                              src.style.whiteSpace = 'nowrap';
                                              wrapper.appendChild(src);
                                          }
                                          root.appendChild(wrapper);
                                      }}
                                      .placeholder=${this.placeholder}
                                      ?disabled=${this.disabled}
                                      @opened-changed=${this._handleComboOpenedChanged}
                                      @filter-changed=${this._handleComboFilter}
                                      @selected-item-changed=${this._handleComboSelectedItemChanged}
                                      @custom-value-set=${this._handleComboCustomValue}
                                  ></vaadin-combo-box>
                              `
                            : html`
                                  <div class="input-wrapper">
                                      <input
                                          id="input"
                                          type=${
                                              this._passwordVisible &&
                                              this._currentType?.inputType ===
                                                  'password'
                                                  ? 'text'
                                                  : this._currentType
                                                        ?.inputType || 'text'
                                          }
                                          .value=${this._currentType?.parse ? this._parsedKey : this.value}
                                          .placeholder=${this.placeholder}
                                          ?disabled=${this.disabled}
                                          @input=${this._handleInputChange}
                                      />
                                  </div>
                              `
                        : ''
                }
                ${
                    showOptionSelect
                        ? this._currentType?.multiple
                            ? html`
                                  <vaadin-multi-select-combo-box
                                      class="multi-select"
                                      .items=${(() => {
                                          const opts =
                                              typeof this._currentType
                                                  ?.options === 'function'
                                                  ? this._currentType.options()
                                                  : this._currentType
                                                        ?.options || [];
                                          return opts.map((opt) => {
                                              const option =
                                                  typeof opt === 'string'
                                                      ? {
                                                            value: opt,
                                                            label: opt,
                                                        }
                                                      : opt;
                                              return {
                                                  value: option.value,
                                                  label:
                                                      option.label ||
                                                      option.value,
                                              };
                                          });
                                      })()}
                                      item-label-path="label"
                                      item-value-path="value"
                                      item-id-path="value"
                                      .selectedItems=${(() => {
                                          const selected = this.value
                                              ? this.value
                                                    .split(',')
                                                    .filter(Boolean)
                                              : [];
                                          const opts =
                                              typeof this._currentType
                                                  ?.options === 'function'
                                                  ? this._currentType.options()
                                                  : this._currentType
                                                        ?.options || [];
                                          return selected.map((v) => {
                                              const opt = opts.find(
                                                  (o) =>
                                                      (typeof o === 'string'
                                                          ? o
                                                          : o.value) === v,
                                              );
                                              if (!opt)
                                                  return { value: v, label: v };
                                              const option =
                                                  typeof opt === 'string'
                                                      ? {
                                                            value: opt,
                                                            label: opt,
                                                        }
                                                      : opt;
                                              return {
                                                  value: option.value,
                                                  label:
                                                      option.label ||
                                                      option.value,
                                              };
                                          });
                                      })()}
                                      ?disabled=${this.disabled}
                                      @selected-items-changed=${this._handleMultiSelectChanged}
                                  ></vaadin-multi-select-combo-box>
                              `
                            : isContextType
                              ? html`
                                    <div class="type-select-wrapper">
                                        <ha-ws-select
                                            class="option-select"
                                            .items=${(() => {
                                                const opts =
                                                    typeof this._currentType
                                                        ?.options === 'function'
                                                        ? this._currentType.options()
                                                        : this._currentType
                                                              ?.options || [];
                                                return opts.map((opt) => {
                                                    const option =
                                                        typeof opt === 'string'
                                                            ? {
                                                                  value: opt,
                                                                  label: opt,
                                                              }
                                                            : opt;
                                                    return {
                                                        label:
                                                            option.label ||
                                                            option.value,
                                                        value: option.value,
                                                        icon: option.icon,
                                                    };
                                                });
                                            })()}
                                            .value=${this._optionValue}
                                            ?disabled=${this.disabled}
                                            @value-changed=${this._handleOptionSelectChange}
                                            hide-arrow
                                        >
                                        </ha-ws-select>
                                        ${
                                            showContextLabel
                                                ? html`<span
                                                      class="context-label"
                                                      >${this._optionValue}</span
                                                  >`
                                                : ''
                                        }
                                    </div>
                                `
                              : html`
                                    <ha-ws-select-arrow
                                        class="option-select${
                                            this._currentType?.hasValue ===
                                            false
                                                ? ' full-width'
                                                : ''
                                        }"
                                        .items=${(() => {
                                            const opts =
                                                typeof this._currentType
                                                    ?.options === 'function'
                                                    ? this._currentType.options()
                                                    : this._currentType
                                                          ?.options || [];
                                            return opts.map((opt) => {
                                                const option =
                                                    typeof opt === 'string'
                                                        ? {
                                                              value: opt,
                                                              label: opt,
                                                          }
                                                        : opt;
                                                return {
                                                    label:
                                                        option.label ||
                                                        option.value,
                                                    value: option.value,
                                                };
                                            });
                                        })()}
                                        .value=${this._currentType?.hasValue === false ? this.value : this._optionValue}
                                        ?disabled=${this.disabled}
                                        @value-changed=${this._handleOptionSelectChange}
                                        hide-arrow
                                    >
                                    </ha-ws-select-arrow>
                                `
                        : ''
                }
                ${showValueLabel ? html`<div class="value-label-container" id="value-label"></div>` : ''}
                ${
                    isCred && !credMasked
                        ? html`
                              <div class="cred-buttons">
                                  <button
                                      class="cred-btn"
                                      ?disabled=${this.disabled}
                                      @click=${this._togglePasswordVisibility}
                                      title=${this._passwordVisible ? 'Hide' : 'Show'}
                                  >
                                      <i
                                          class="fa ${this._passwordVisible ? 'fa-eye-slash' : 'fa-eye'}"
                                      ></i>
                                  </button>
                                  ${
                                      this._credEditing
                                          ? html`
                                                <button
                                                    class="cred-btn"
                                                    ?disabled=${this.disabled}
                                                    @click=${this._cancelCredEdit}
                                                    title="Cancel"
                                                >
                                                    <i class="fa fa-times"></i>
                                                </button>
                                            `
                                          : ''
                                  }
                              </div>
                          `
                        : ''
                }
                ${
                    this._currentType?.expand
                        ? html`
                              <button
                                  class="expand-button"
                                  ?disabled=${this.disabled}
                                  @click=${this._handleExpand}
                                  title="Expand editor"
                              >
                                  <i class="fa fa-ellipsis-h"></i>
                              </button>
                          `
                        : ''
                }
            </div>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-typed-input': NRTypedInput;
    }
}

defineElement('ha-ws-typed-input', NRTypedInput);
