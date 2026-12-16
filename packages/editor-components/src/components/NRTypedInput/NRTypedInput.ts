import '../NRCombobox/NRCombobox.js';
import '../NRSelect/NRSelect.js';

import type { PropertyValues } from 'lit';
import { css, html, LitElement, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { live } from 'lit/directives/live.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

import {
    canListContextKeys,
    getContextKeys,
} from '../../utils/context-keys.js';
import { defineElement } from '../../utils/define-element.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import { isSvgIcon } from '../../utils/icons.js';
import { hasMustacheTags } from '../../utils/mustache-tags.js';
import { NR_TYPE_ICONS } from '../../utils/nr-type-icons.js';
import type { EditorEditOptions, NRSettings } from '../../utils/red.js';
import { getRed, setRedSettings } from '../../utils/red.js';
import { t } from '../../utils/translate.js';
import { hasInputError, ValueElementMixin } from '../../utils/value-element.js';
import type { NRSelectItem } from '../NRSelect/NRSelect.js';

export type { EditorEditOptions, NRSettings };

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

/** Read context settings from RED.settings (matching Node-RED runtime). */
function getContextSettings(): NRSettings['context'] | undefined {
    return getRed()?.settings?.context;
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
    if (/^\.|\.$/.test(expr)) return t('typedInput.error.property');
    if (/\.\./.test(expr)) return t('typedInput.error.property');
    const openBrackets = (expr.match(/\[/g) || []).length;
    const closeBrackets = (expr.match(/\]/g) || []).length;
    if (openBrackets !== closeBrackets) return t('typedInput.error.property');
    return true;
}

/** A whole value that Node-RED fills in from the environment. */
const ENV_VARIABLE = /^\$(\{[^}]+\}|\([a-z_]\w*\))$/i;

/** Like `CSS.escape`, which jsdom lacks. */
function escapeId(id: string): string {
    return id.replace(/[^\w-]/g, '\\$&');
}

/** A built-in type with its label keys translated. */
function translated(type: TypedInputType): TypedInputType {
    // msg., flow. and global. are names, not words
    const label = (key: string) =>
        key.startsWith('typedInput.') ? t(key) : key;
    return {
        ...type,
        label: label(type.label),
        ...(Array.isArray(type.options) && {
            options: type.options.map((o) => ({
                ...o,
                ...(o.label && { label: label(o.label) }),
            })),
        }),
    };
}

/**
 * A value with a type, like Node-RED's `typedInput`.
 *
 * `type` and `value` are stored config: the component rewrites them only when
 * the user picks or types something, and fires events only then. A type that
 * isn't in `types` is kept and shown as an "unavailable" entry with its value
 * as plain text, and a value that isn't among a type's options is kept too.
 *
 * With `type-field`, the host binds to Node-RED's own fill and read: give it
 * `id="node-input-<key>"`, and it keeps a hidden `node-input-<type-field>`
 * input in step with `type`.
 *
 * @fires value-changed - `{type, value}` on user input only
 * @fires change - on user input, for Node-RED's validation
 */
export class NRTypedInput extends ValueElementMixin(LitElement) {
    static override shadowRootOptions: ShadowRootInit = {
        ...LitElement.shadowRootOptions,
        delegatesFocus: true,
    };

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
        setRedSettings(settings);
    }

    /**
     * The value a type starts with: its `default`, or the first option when the
     * options are the value. Empty for a type the user types into.
     */
    static initialValue(type: string | TypedInputType): string {
        const definition =
            typeof type === 'string' ? NRTypedInput.DEFAULT_TYPES[type] : type;
        if (!definition) return '';
        const { default: fallback, hasValue, options } = definition;
        if (Array.isArray(fallback)) return fallback.join(',');
        if (fallback !== undefined) return fallback;
        if (!options || hasValue === true) return '';
        const first = (typeof options === 'function' ? options() : options)[0];
        return (typeof first === 'string' ? first : first?.value) ?? '';
    }

    @property({ type: Array }) types: (string | TypedInputType)[] = [
        'str',
        'num',
        'bool',
        'json',
    ];

    @property({ attribute: 'type' }) _type = 'str';
    @property() placeholder = '';
    /** Accessible name of the control, already translated. */
    @property() label = '';
    @property({ type: Boolean }) disabled = false;
    /** An empty value is valid, whatever the type. */
    @property({ type: Boolean, attribute: 'allow-blank' }) allowBlank = false;
    /** JSON with Mustache tags isn't checked: the server renders them first. */
    @property({ type: Boolean, attribute: 'allow-templates' })
    allowTemplates = false;

    /** The stored key of the type, e.g. `valueType`. */
    @property({ attribute: 'type-field' }) typeField = '';

    // Set on the host by a lib row, or by Node-RED's validation
    @property({ attribute: 'aria-invalid' }) _hostInvalid: string | null = null;
    @property({ attribute: 'aria-required' }) _hostRequired: string | null =
        null;

    @property({ attribute: 'class' }) _hostClass: string | null = null;

    // The second dropdown of a type that has both options and a value
    @state() private _optionValue = '';
    @state() private _credEditing = false;
    @state() private _passwordVisible = false;

    // What the user last had under each kind of type, restored on a re-pick
    private _oldValues: Record<string, string> = {};
    private _cache?: {
        types: (string | TypedInputType)[];
        list: TypedInputType[];
    };

    constructor() {
        super();
        this.upgradeProperties('type');
    }

    get type(): string {
        return this._type;
    }

    set type(type: string) {
        this._type = type;
    }

    /** Returns true if the icon string is inline SVG. */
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
            width: 100%;
            box-sizing: border-box;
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
            flex: 0 1 auto;
            min-width: 0;
        }

        .context-label {
            position: absolute;
            bottom: 0;
            line-height: 1;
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

        /* A type with no value: its name is all there is, so it is the box */
        .typed-input-container.type-only {
            background: var(--nrwc-background-subtle, #f7f7f7);
        }

        .type-only > .type-select-wrapper,
        .type-only .type-select {
            flex: 1;
            min-width: 0;
        }

        /* Constrain ha-ws-select when used as type selector */
        ha-ws-select.type-select {
            /* a long name, like an unavailable type's, ends in an ellipsis
               instead of running over the next control */
            flex: 0 1 auto;
            min-width: 0;
            /* the button's focus outline is to reach the box's edges */
            padding: 0;
        }

        .type-label {
            margin-right: 4px;
        }

        .sr-only {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }

        .type-icon {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            margin-right: 4px;
            width: 13px;
            min-width: 13px;
        }

        /* the icon alone takes the middle of a box as wide as a menu of types */
        .type-icon:has(+ .sr-only) {
            margin: 0 7px;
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
            gap: 2px;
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

        .multi-select {
            display: flex;
            flex: 1;
            flex-wrap: wrap;
            align-items: center;
            gap: 4px 10px;
            min-width: 0;
            margin: 0;
            padding: 4px 8px;
            border: none;
            border-left: 1px solid var(--nrwc-border-color, #ccc);
        }

        .multi-select label {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            margin: 0;
        }

        ha-ws-combobox {
            flex: 1;
            border-left: 1px solid var(--nrwc-border-color, #ccc);
        }

        .typed-input-container:focus-within {
            border-color: var(
                --nrwc-focus-ring-color,
                var(--red-ui-form-input-focus-color, #5596e6)
            );
        }

        :host(.input-error) .typed-input-container,
        .typed-input-container.error {
            border-color: var(
                --nrwc-border-color-error,
                var(--red-ui-form-input-border-error-color, rgb(214, 97, 95))
            );
        }

        /* The selects sit flush inside the typed input's border */
        ha-ws-select::part(button) {
            /* 34px in all, with the box's border */
            min-height: 32px;
            border: none;
            border-radius: 0;
            padding: 0 8px;
            min-width: 40px;
            white-space: nowrap;
        }

        ha-ws-select.type-select::part(button) {
            gap: 4px;
            min-width: 0;
            padding: 0 7px 0 9px;
            border-radius: 3px 0 0 3px;
            background: var(--nrwc-background-subtle, #f7f7f7);
        }

        /* Option select variant - separator on the left */
        ha-ws-select.option-select {
            border-left: 1px solid var(--nrwc-border-color, #ccc);
            flex: 0 0 auto;
        }

        ha-ws-select.option-select.full-width {
            flex: 1 1 auto;
        }

        ha-ws-select.option-select::part(button) {
            min-width: auto;
            padding: 0 6px;
            background: var(--nrwc-background-subtle, #f7f7f7);
        }

        ha-ws-select.option-select.full-width::part(button) {
            min-width: 0;
            padding-left: 8px;
        }

        /* The outline follows the box's corners */
        .type-only ha-ws-select.type-select::part(button) {
            border-radius: 3px;
        }

        .typed-input-container
            > .type-select-wrapper:last-child
            ha-ws-select.option-select::part(button),
        .typed-input-container
            > ha-ws-select.option-select:last-child::part(button) {
            border-radius: 0 3px 3px 0;
        }

        ha-ws-select::part(button):hover {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        ha-ws-select[disabled]::part(button):hover {
            background: var(--nrwc-background-subtle, #f7f7f7);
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
            visibility: hidden;
        }

        /* As Node-RED: the red border is always there, the reason on request,
           so it never covers the row above unasked */
        .typed-input-container:hover > .error-tooltip,
        .typed-input-container:focus-within > .error-tooltip {
            visibility: visible;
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
        str: {
            value: 'str',
            label: 'typedInput.type.str',
            icon: NR_TYPE_ICONS.str,
        },
        num: {
            value: 'num',
            label: 'typedInput.type.num',
            icon: NR_TYPE_ICONS.num,
            validate: (v: string) =>
                !isNaN(Number(v)) || t('typedInput.error.number'),
        },
        bool: {
            value: 'bool',
            label: 'typedInput.type.bool',
            icon: NR_TYPE_ICONS.bool,
            options: [
                { value: 'true', label: 'true' },
                { value: 'false', label: 'false' },
            ],
            hasValue: false,
        },
        json: {
            value: 'json',
            label: 'typedInput.type.json',
            icon: NR_TYPE_ICONS.json,
            validate: (v: string) => {
                if (ENV_VARIABLE.test(v)) return true;
                try {
                    JSON.parse(v);
                    return true;
                } catch (_e) {
                    return t('typedInput.error.json');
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
                const editor = getRed()?.editor;
                if (editor?.editJSON) {
                    editor.editJSON({
                        value: pretty,
                        stateId: editor.generateViewStateId?.(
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
            label: 'typedInput.type.re',
            icon: NR_TYPE_ICONS.re,
        },
        date: {
            value: 'date',
            label: 'typedInput.type.date',
            icon: FA_ICONS.clock,
            hasValue: false,
            options: [
                { value: '', label: 'typedInput.date.ms' },
                { value: 'iso', label: 'ISO 8601' },
                { value: 'object', label: 'typedInput.date.object' },
            ],
        },
        jsonata: {
            value: 'jsonata',
            label: 'typedInput.type.jsonata',
            icon: NR_TYPE_ICONS.jsonata,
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
                        if (depth < 0) return t('typedInput.error.expression');
                    }
                    if (inStr) return t('typedInput.error.string');
                    if (depth !== 0) return t('typedInput.error.brackets');
                    return true;
                } catch (_e) {
                    return t('typedInput.error.expression');
                }
            },
            expand: function (this: { value(v?: string): string | void }) {
                const valueFn = this.value.bind(this);
                const current = valueFn() as string;
                // JSONata stores \n as \t in the compact form
                const expanded = current.replace(/\t/g, '\n');
                const editor = getRed()?.editor;
                if (editor?.editExpression) {
                    editor.editExpression({
                        value: expanded,
                        stateId: editor.generateViewStateId?.(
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
            label: 'typedInput.type.bin',
            icon: NR_TYPE_ICONS.bin,
            expand: function (this: { value(v?: string): string | void }) {
                const valueFn = this.value.bind(this);
                const current = valueFn() as string;
                const editor = getRed()?.editor;
                if (editor?.editBuffer) {
                    editor.editBuffer({
                        value: current,
                        stateId: editor.generateViewStateId?.(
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
            label: 'typedInput.type.env',
            icon: NR_TYPE_ICONS.env,
            autoComplete: (val: string): AutoCompleteOption[] => {
                const envVars = getRed()?.utils?.getEnvVars?.() ?? [];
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
            label: 'typedInput.type.cred',
            icon: FA_ICONS.lock,
            inputType: 'password',
        },
        node: {
            value: 'node',
            label: 'typedInput.type.node',
            icon: NR_TYPE_ICONS.node,
            expand: function (this: { value(v?: string): string | void }) {
                const valueFn = this.value.bind(this);
                if (getRed()?.view?.selectNodes) {
                    getRed()?.tray?.hide?.();
                    getRed()?.view?.selectNodes?.({
                        single: true,
                        selected: [valueFn() as string],
                        onselect(selection: { id: string }) {
                            valueFn(selection.id);
                            getRed()?.tray?.show?.();
                        },
                        oncancel() {
                            getRed()?.tray?.show?.();
                        },
                    });
                }
            },
        },
        'conf-types': {
            value: 'conf-types',
            label: 'typedInput.type.conf-types',
            icon: FA_ICONS.cog,
            hasValue: false,
            options: (): TypedInputOption[] => {
                const getDefs = getRed()?.nodes?.registry?.getNodeDefinitions;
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
                const getDefs = getRed()?.nodes?.registry?.getNodeDefinitions;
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

    override connectedCallback() {
        super.connectedCallback();
        // before Node-RED fills the fields, which it does synchronously
        this._bindTypeInput();
    }

    protected override willUpdate(changed: PropertyValues) {
        if (changed.has('typeField') && this.isConnected) {
            this._bindTypeInput();
        }
        if (changed.has('_type')) {
            this._credEditing = false;
            this._passwordVisible = false;
        }
    }

    protected override firstUpdated(changed: PropertyValues) {
        super.firstUpdated(changed);
    }

    protected override updated(changed: PropertyValues) {
        super.updated(changed);
        const type = this._currentType;
        if (type?.valueLabel) {
            const container = this.shadowRoot?.getElementById('value-label');
            if (container) type.valueLabel(container, this.value);
        }
    }

    /**
     * The hidden `node-input-<typeField>` input that Node-RED fills and reads.
     * Its `value` is this element's `type`, so neither can go stale.
     */
    private _bindTypeInput() {
        const key = this.typeField || this.getAttribute('type-field');
        if (!key) return;
        const root = this.getRootNode() as Document | ShadowRoot;
        const id = `node-input-${key}`;
        let input = root.querySelector<HTMLInputElement>(`#${escapeId(id)}`);
        if (!input) {
            input = document.createElement('input');
            input.type = 'hidden';
            input.id = id;
            this.after(input);
        } else if (
            // not one already bound, by this element or one it replaces
            !Object.getOwnPropertyDescriptor(input, 'value') &&
            input.value
        ) {
            this.type = input.value;
        }
        Object.defineProperty(input, 'value', {
            configurable: true,
            get: () => this.type,
            set: (type: unknown) => {
                this.type = String(type ?? '');
            },
        });
    }

    /** The types on offer, with their context stores and labels filled in. */
    private get _typeList(): TypedInputType[] {
        if (this._cache?.types === this.types) return this._cache.list;
        const list = this.types.map((type) => {
            if (typeof type !== 'string') return type;
            const builtin = NRTypedInput.DEFAULT_TYPES[type];
            if (!builtin) return { value: type, label: type };
            return this._withContext(translated(builtin));
        });
        this._cache = { types: this.types, list };
        return list;
    }

    /** Context stores and key completions for flow and global. */
    private _withContext(type: TypedInputType): TypedInputType {
        const scope = type.value;
        if (scope !== 'flow' && scope !== 'global') return type;
        const updated = { ...type };
        const ctx = getContextSettings();
        // Store dropdown: only when >= 2 stores
        if (ctx && ctx.stores.length >= 2) {
            updated.options = [...ctx.stores]
                .sort((a, b) => {
                    if (a === ctx.default) return -1;
                    if (b === ctx.default) return 1;
                    return a.localeCompare(b);
                })
                .map((store) => ({
                    value: store,
                    label: store,
                    icon: FA_ICONS.database,
                }));
        }
        if (canListContextKeys()) {
            updated.autoComplete = this._createContextAutoComplete(scope);
        }
        return updated;
    }

    /** Undefined while `type` isn't among `types`. */
    private get _currentType(): TypedInputType | undefined {
        return this._typeList.find((type) => type.value === this.type);
    }

    private _optionsOf(type?: TypedInputType): TypedInputOption[] {
        const options =
            typeof type?.options === 'function'
                ? type.options()
                : (type?.options ?? []);
        return options.map((option) =>
            typeof option === 'string'
                ? { value: option, label: option }
                : option,
        );
    }

    /** The value without its context store, and that store. */
    private get _parsed(): { value: string; option: string } {
        const type = this._currentType;
        const value = String(this.value);
        if (!type?.parse) return { value, option: this._optionValue };
        const fallback =
            getContextSettings()?.default ??
            this._optionsOf(type)[0]?.value ??
            '';
        const parsed = type.parse(value, fallback);
        return { value: parsed.value, option: parsed.option || fallback };
    }

    private get _errorMessage(): string {
        const validate = this._currentType?.validate;
        if (!validate) return '';
        const value = String(this.value);
        if (this.allowBlank && value === '') return '';
        if (
            this.allowTemplates &&
            this.type === 'json' &&
            hasMustacheTags(value)
        ) {
            return '';
        }
        if (typeof validate !== 'function') {
            return validate.test(value) ? '' : t('typedInput.error.format');
        }
        const valid = validate(value, {});
        if (typeof valid === 'string') return valid;
        return valid ? '' : t('typedInput.error.value');
    }

    private _emitChange() {
        this.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { type: this.type, value: this.value },
                bubbles: true,
                composed: true,
            }),
        );
        this.dispatchEvent(new Event('change', { bubbles: true }));
    }

    /** A change made by the user. */
    private _userValue(value: string) {
        this.value = value;
        this._emitChange();
    }

    /** `text` as stored with its context store, for the types that have one. */
    private _withStore(text: string, store: string): string {
        const type = this._currentType;
        return type?.parse && type.export ? type.export(text, store) : text;
    }

    /** A value typed without its store. */
    private _userText(text: string) {
        this._userValue(this._withStore(text, this._parsed.option));
    }

    /**
     * The user picked another type: carry the value over as Node-RED does, or
     * restore what this kind of type had before.
     */
    private _pickType(value: string) {
        if (value === this.type) return;
        const previous = this._currentType;
        const next = this._typeList.find((type) => type.value === value);
        if (!next) return;

        // an unavailable type's value was plain text
        const hasOwnValues =
            previous &&
            (previous.hasValue === false ||
                (previous.options && previous.hasValue !== true));
        this._oldValues[hasOwnValues ? previous.value : '_'] = this.value;

        const options = this._optionsOf(next);
        const initial = NRTypedInput.initialValue(next);
        let newValue: string;
        if (
            (next.options && next.hasValue !== true) ||
            next.hasValue === false
        ) {
            newValue = this._oldValues[next.value] ?? initial;
        } else {
            const fallback = Array.isArray(next.default)
                ? next.default.join(',')
                : next.default;
            newValue = this._oldValues._ || fallback || '';
        }
        if (next.options && next.hasValue !== false) {
            this._optionValue = options[0]?.value ?? '';
        }
        this.type = next.value;
        this._userValue(newValue);
    }

    /**
     * Calls the type's expand function with a `this` that reads and writes the
     * value, as Node-RED's typedInput does.
     */
    private _handleExpand() {
        const expand = this._currentType?.expand;
        if (!expand || this.disabled) return;

        const context = {
            value: (...args: [string?]): string | void => {
                if (args.length === 0) return this.value;
                this._userValue(args[0] as string);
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
        this._userValue('');
    }

    private _cancelCredEdit() {
        this._credEditing = false;
        this._passwordVisible = false;
        this._userValue('__PWRD__');
    }

    private _togglePasswordVisibility() {
        this._passwordVisible = !this._passwordVisible;
    }

    /** Completes the keys of flow or global context, in the selected store. */
    private _createContextAutoComplete(
        scope: 'flow' | 'global',
    ): (value: string) => Promise<AutoCompleteOption[]> {
        return async (val: string): Promise<AutoCompleteOption[]> => {
            const store =
                this._parsed.option ||
                getContextSettings()?.default ||
                'default';
            const keys = await getContextKeys(scope, store, val);
            const search = val.toLowerCase();
            // `a.` also leads to keys that need brackets, `a["b c"]`
            const bracket = search.endsWith('.')
                ? `${search.slice(0, -1)}["`
                : search;
            return keys
                .map((k) => {
                    const lower = k.toLowerCase();
                    const idx = lower.indexOf(search);
                    return {
                        value: k,
                        label: k,
                        i: idx > -1 ? idx : lower.indexOf(bracket),
                    };
                })
                .filter((k) => k.i > -1)
                .sort((a, b) => a.i - b.i);
        };
    }

    /** The type's completions as list items. */
    private readonly _search = async (query: string) => {
        let search = this._currentType?.autoComplete;
        if (!search) return [];
        // a factory takes no argument
        if (search.length === 0) {
            search = (
                search as () => (value: string) => AutoCompleteOption[]
            )();
        }
        const results = await (
            search as (value: string) => Promise<AutoCompleteOption[]>
        )(query);
        return results.map((r) => ({
            value: r.value,
            label: typeof r.label === 'string' ? r.label : r.value,
            description: r.source?.join(', '),
        }));
    };

    private _handleInputChange(e: Event) {
        this._userText((e.target as HTMLInputElement).value);
    }

    private _handleComboboxChange(e: CustomEvent<{ value: string }>) {
        // only the typed input's own {type, value} event leaves it
        e.stopPropagation();
        this._userText(e.detail.value);
    }

    private _handleTypeSelectChange(e: CustomEvent<{ value: string }>) {
        e.stopPropagation();
        this._pickType(e.detail.value);
    }

    private _handleOptionSelectChange(e: CustomEvent<{ value: string }>) {
        e.stopPropagation();
        const picked = e.detail.value;
        const type = this._currentType;
        if (type?.hasValue === false) {
            this._userValue(picked);
            return;
        }
        const { value } = this._parsed;
        this._optionValue = picked;
        // the context store is part of the stored value
        if (type?.parse) this._userValue(this._withStore(value, picked));
        else this._emitChange();
    }

    /** Toggles one of a `multiple` type's options; others stay as stored. */
    private _toggleOption(option: string, on: boolean) {
        const selected = String(this.value).split(',').filter(Boolean);
        const next = on
            ? [...selected, option]
            : selected.filter((v) => v !== option);
        this._userValue(next.join(','));
    }

    getValue(): string {
        const type = this._currentType;
        // For types with parse, the value is already in exported form
        if (type?.export && !type.parse) {
            return type.export(this.value, this._optionValue);
        }
        return this.value;
    }

    /** Set by the node editor: kept as given, with no event. */
    setValue(value: string, type?: string) {
        if (type !== undefined) this.type = type;
        this.value = value;
    }

    validate(): boolean {
        return !this._errorMessage;
    }

    override focus(options?: FocusOptions) {
        const target = [
            'ha-ws-combobox',
            'input',
            '.option-select',
            'button',
            '.type-select',
        ]
            .map((s) => this.shadowRoot?.querySelector<HTMLElement>(s))
            .find(Boolean);
        target?.focus(options);
    }

    private _renderTypeSelect() {
        const items: NRSelectItem[] = this._typeList.map((type) => ({
            label: type.label,
            value: type.value,
            icon: type.icon,
        }));
        const type = this._currentType;
        if (!type) {
            items.unshift({
                value: this.type,
                label: t('typedInput.unavailable', { type: this.type }),
            });
        }
        if (items.length > 1) {
            return html`<ha-ws-select
                class="type-select"
                label=${this.label}
                .items=${items}
                .value=${this.type}
                ?disabled=${this.disabled}
                @value-changed=${this._handleTypeSelectChange}
                arrow-side="left"
            >
            </ha-ws-select>`;
        }
        // An icon stands for the name, as on a menu of types. The name shows
        // if the type asks for it, or if the box would hold nothing else.
        const iconOnly =
            isSvgIcon(type?.icon) &&
            type?.showLabel !== true &&
            (type?.hasValue !== false || this._optionsOf(type).length > 0);
        // focusable from a label click when the type has no control at all
        return html`<div
            class="type-select"
            title=${type?.label ?? ''}
            tabindex="-1"
        >
            ${
                isSvgIcon(type?.icon)
                    ? html`<span class="type-icon"
                          >${unsafeHTML(type?.icon ?? '')}</span
                      >`
                    : ''
            }
            <span class=${iconOnly ? 'sr-only' : 'type-label'}
                >${type?.label}</span
            >
        </div>`;
    }

    private _renderText(invalid: boolean, required: boolean) {
        const type = this._currentType;
        const text = this._parsed.value;
        if (type?.autoComplete) {
            return html`<ha-ws-combobox
                .value=${text}
                .search=${this._search}
                label=${this.label}
                placeholder=${this.placeholder}
                .invalid=${invalid}
                .required=${required}
                ?disabled=${this.disabled}
                @value-changed=${this._handleComboboxChange}
            ></ha-ws-combobox>`;
        }
        const password =
            type?.inputType === 'password' && this._passwordVisible;
        return html`<div class="input-wrapper">
            <input
                id="input"
                type=${password ? 'text' : (type?.inputType ?? 'text')}
                .value=${live(text)}
                .placeholder=${this.placeholder}
                aria-label=${this.label || nothing}
                aria-invalid=${invalid ? 'true' : nothing}
                aria-required=${required ? 'true' : nothing}
                ?disabled=${this.disabled}
                @input=${this._handleInputChange}
            />
        </div>`;
    }

    private _renderOptions(
        options: TypedInputOption[],
        invalid: boolean,
        required: boolean,
    ) {
        const type = this._currentType!;
        if (type.multiple) {
            const selected = String(this.value).split(',');
            return html`<fieldset
                class="multi-select"
                aria-label=${this.label || type.label}
                ?disabled=${this.disabled}
            >
                ${options.map(
                    (o) =>
                        html`<label
                            ><input
                                type="checkbox"
                                aria-invalid=${invalid ? 'true' : nothing}
                                .checked=${selected.includes(o.value)}
                                @change=${(e: Event) =>
                                    this._toggleOption(
                                        o.value,
                                        (e.target as HTMLInputElement).checked,
                                    )}
                            />${o.label ?? o.value}</label
                        >`,
                )}
            </fieldset>`;
        }
        const isContextType = type.value === 'flow' || type.value === 'global';
        const store = this._parsed.option;
        const valueIsOption = type.hasValue === false;
        const select = html`<ha-ws-select
            class="option-select${valueIsOption ? ' full-width' : ''}"
            label=${this.label}
            .invalid=${invalid && valueIsOption}
            .required=${required && valueIsOption}
            .items=${options.map((o) => ({
                label: o.label || o.value,
                value: o.value,
                icon: isContextType ? o.icon : undefined,
            }))}
            .value=${valueIsOption ? this.value : store}
            ?disabled=${this.disabled}
            @value-changed=${this._handleOptionSelectChange}
            ?hide-arrow=${!valueIsOption}
        >
        </ha-ws-select>`;
        if (!isContextType) return select;
        return html`<div class="type-select-wrapper">
            ${select}
            ${
                (getContextSettings()?.stores.length ?? 0) >= 2 && store
                    ? html`<span class="context-label">${store}</span>`
                    : ''
            }
        </div>`;
    }

    override render() {
        const type = this._currentType;
        const error = this._errorMessage;
        const invalid =
            !!error ||
            this._hostInvalid === 'true' ||
            hasInputError(this._hostClass);
        const required = this._hostRequired === 'true';

        const isCred = type?.value === 'cred';
        const credMasked =
            isCred && this.value === '__PWRD__' && !this._credEditing;
        const nodeInfo =
            type?.value === 'node' && this.value
                ? getRed()?.nodes?.node?.(this.value)
                : null;
        const nodeColor = nodeInfo
            ? (getRed()?.utils?.getNodeColor?.(nodeInfo.type, nodeInfo._def) ??
              '#ddd')
            : '#ddd';
        const nodeName = nodeInfo
            ? (getRed()?.utils?.getNodeLabel?.(nodeInfo, nodeInfo.id) ??
              nodeInfo.name ??
              nodeInfo.id)
            : '';
        // an unavailable type's value is plain text
        const showInput =
            type?.hasValue !== false &&
            !type?.valueLabel &&
            !credMasked &&
            !nodeInfo;
        const showValueLabel = type?.valueLabel && type.hasValue !== false;
        const options = this._optionsOf(type);
        const typeOnly = type?.hasValue === false && options.length === 0;

        return html`
            <div
                class=${classMap({
                    'typed-input-container': true,
                    error: invalid,
                    disabled: this.disabled,
                    'type-only': typeOnly,
                })}
            >
                ${error ? html`<div class="error-tooltip">${error}</div>` : ''}
                <div class="type-select-wrapper">
                    ${this._renderTypeSelect()}
                </div>
                ${
                    credMasked
                        ? html`
                              <div class="cred-masked">
                                  ${unsafeHTML(FA_ICONS.asterisk.repeat(5))}
                              </div>
                              <div class="cred-buttons">
                                  <button
                                      type="button"
                                      class="cred-btn"
                                      ?disabled=${this.disabled}
                                      @click=${this._startCredEdit}
                                      title=${t('typedInput.editCredential')}
                                      aria-label=${t('typedInput.editCredential')}
                                  >
                                      ${unsafeHTML(FA_ICONS.pencil)}
                                  </button>
                              </div>
                          `
                        : ''
                }
                ${
                    nodeInfo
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
                ${showInput ? this._renderText(invalid, required) : ''}
                ${
                    options.length > 0
                        ? this._renderOptions(options, invalid, required)
                        : ''
                }
                ${showValueLabel ? html`<div class="value-label-container" id="value-label"></div>` : ''}
                ${isCred && !credMasked ? this._renderCredButtons() : ''}
                ${
                    type?.expand
                        ? html`
                              <button
                                  type="button"
                                  class="expand-button"
                                  ?disabled=${this.disabled}
                                  @click=${this._handleExpand}
                                  title=${t('typedInput.expand')}
                                  aria-label=${t('typedInput.expand')}
                              >
                                  ${unsafeHTML(FA_ICONS.ellipsisH)}
                              </button>
                          `
                        : ''
                }
            </div>
        `;
    }

    private _renderCredButtons() {
        const toggle = t(
            this._passwordVisible
                ? 'typedInput.hidePassword'
                : 'typedInput.showPassword',
        );
        return html`<div class="cred-buttons">
            <button
                type="button"
                class="cred-btn"
                ?disabled=${this.disabled}
                @click=${this._togglePasswordVisibility}
                title=${toggle}
                aria-label=${toggle}
            >
                ${unsafeHTML(
                    this._passwordVisible ? FA_ICONS.eyeSlash : FA_ICONS.eye,
                )}
            </button>
            ${
                this._credEditing
                    ? html`<button
                          type="button"
                          class="cred-btn"
                          ?disabled=${this.disabled}
                          @click=${this._cancelCredEdit}
                          title=${t('common.cancel')}
                          aria-label=${t('common.cancel')}
                      >
                          ${unsafeHTML(FA_ICONS.times)}
                      </button>`
                    : ''
            }
        </div>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-typed-input': NRTypedInput;
    }
}

defineElement('ha-ws-typed-input', NRTypedInput);
