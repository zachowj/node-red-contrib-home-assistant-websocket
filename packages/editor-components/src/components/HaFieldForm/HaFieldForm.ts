import '../FormRow/NRCheckbox.js';
import '../FormRow/NRNumberField.js';
import '../FormRow/NRTextField.js';
import '../HaPropertyCombobox/HaPropertyCombobox.js';
import '../HaSelector/HaAreaSelector.js';
import '../HaSelector/HaDeviceSelector.js';
import '../HaSelector/HaEntitySelector.js';
import '../HaSelector/HaFloorSelector.js';
import '../HaSelector/HaLabelSelector.js';
import './HaCheckboxGroup.js';
import './HaColorField.js';
import './HaDateTimeField.js';
import './HaDurationField.js';
import './HaMediaField.js';
import './HaMediaList.js';
import './HaStructuredField.js';
import './HaTextArea.js';
import '../NRCombobox/NRCombobox.js';
import './HaTextList.js';
import '../NRSelect/NRSelect.js';
import '../NRTypedInput/NRTypedInput.js';

import { css, html, LitElement, nothing, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';

import { getHaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import {
    colorTempUnit,
    fieldKind,
    fieldRange,
    startingValue,
    suggests,
} from '../../utils/field-kind.js';
import { applyLabels, type FieldLabels } from '../../utils/field-labels.js';
import {
    dataSets,
    type FieldProblem,
    fieldProblems,
} from '../../utils/field-problems.js';
import {
    DYNAMIC_SOURCES,
    entityConfig,
    type FieldDef,
    type FieldEntry,
    type FieldSection,
    type FieldSource,
    fieldSupported,
    type FieldValue,
    FIXED_VALUE,
    hasIncludeCheckbox,
    JSONATA,
    rangeText,
    sectionIsOpen,
    startingEntry,
    suggestConfig,
    textConfig,
    withEntry,
    withoutEntry,
} from '../../utils/field-schema.js';
import {
    acceptsString,
    constantConfig,
    durationConfig,
    isMultiple,
    numberConfig,
    selectOptions,
} from '../../utils/selectors.js';
import {
    fieldSuggestions,
    nameOf,
    type Suggestion,
    SUGGESTION_KINDS,
} from '../../utils/suggestions.js';
import { t } from '../../utils/translate.js';
import type { NRSelectItem } from '../NRSelect/NRSelect.js';
import type { TypedInputType } from '../NRTypedInput/NRTypedInput.js';

// env and jsonata are named like the typed input's types
const SOURCE_LABELS: Record<FieldSource, string> = {
    [FIXED_VALUE]: 'fieldForm.source.value',
    msg: 'fieldForm.source.msg',
    flow: 'fieldForm.source.flow',
    global: 'fieldForm.source.global',
    env: 'common.env',
    [JSONATA]: 'common.jsonata',
};

/** What the user last had in a field, to bring back on a way back. */
interface Remembered {
    /** The entry when the field was unticked. */
    unticked?: FieldEntry;
    /** The fixed value before a dynamic source took over. */
    fixed?: FieldEntry;
}

/**
 * A form of an action's fields, built from a schema: required fields always,
 * optional fields behind an include checkbox. Each field is a fixed value in a
 * widget for its selector or a typed dynamic source.
 *
 * `value` holds the included fields only (`{ [name]: { type, value } }`) and
 * changes only in response to the user.
 *
 * @fires change - `{ value }` on user input only
 * @fires validity-change - `{ problems: [{ name, kind, message }] }` whenever
 *   the problems found in the value change; `kind` is `required`, `value` or
 *   `expression`
 *
 * Tag: `<ha-ws-field-form>`
 */
export class HaFieldForm extends LitElement {
    static override styles = css`
        :host {
            display: block;
            color: var(--nrwc-text-color, var(--red-ui-form-text-color, #555));
            font-family: var(--nrwc-font-family, inherit);
        }

        details {
            margin-bottom: 8px;
        }

        summary {
            cursor: pointer;
            font-weight: bold;
            margin-bottom: 8px;
        }

        .field {
            margin-bottom: 12px;
        }

        /* the label column of Node-RED's own rows: 100px and a 4px gap */
        .line {
            display: flex;
            align-items: flex-start;
            gap: 4px;
        }

        .name {
            flex: 0 0 100px;
            padding: 7px 0;
            line-height: 20px;
            overflow-wrap: anywhere;
        }

        /* the control's column, with its messages under it, so a label that
           wraps doesn't push them down */
        .body {
            flex: 1 1 0;
            min-width: 0;
        }

        .row {
            display: flex;
            align-items: flex-start;
            gap: 4px;
        }

        /* the include checkbox: a column of its own after the control, only on
           a field that can be left out, so a required field's input runs
           to the row's edge */
        .tick {
            /* first in the DOM so it is first in tab order, last on screen */
            order: 3;
            flex: 0 0 20px;
            display: flex;
            justify-content: center;
            padding-top: 10px;
        }

        .tick input {
            margin: 0;
        }

        .control {
            flex: 1 1 0;
            min-width: 0;
            display: flex;
            align-items: flex-start;
            gap: 4px;
        }

        /* an unticked field shows its input, unusable, so the row keeps its shape */
        .control.off {
            opacity: 0.5;
            pointer-events: none;
            user-select: none;
        }

        .widget {
            flex: 1 1 0;
            min-width: 0;
        }

        .widget > * {
            margin-bottom: 0;
        }

        /* the checkbox row puts its box 4px down; centre it in the 34px line,
           as the include box is */
        .widget > ha-ws-checkbox {
            padding-top: 6px;
        }

        /* the source button looks like a typed input's type button */
        .control > ha-ws-select::part(button) {
            background: var(--nrwc-background-subtle, #f7f7f7);
        }

        .control > ha-ws-select::part(button):hover {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        .unsupported,
        .set-in-data {
            font-style: italic;
        }

        /* a lone combobox has no typed-input box around it to draw its border */
        ha-ws-combobox {
            box-sizing: border-box;
            min-height: 34px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
            background: var(--nrwc-input-background, #fff);
        }

        .constant {
            /* on the label's line: the same 7px of padding */
            display: block;
            align-self: flex-start;
            padding: 7px 0;
            font-family: var(
                --nrwc-font-family-monospace,
                var(--red-ui-monospace-font, monospace)
            );
        }

        .problem {
            margin: 2px 0 0;
            font-size: 0.85em;
        }

        .star {
            margin-left: 2px;
            color: var(
                --nrwc-error-color,
                var(--red-ui-text-color-error, #c00)
            );
        }

        .sr-only {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }

        .problem.value {
            color: var(
                --nrwc-warning-color,
                var(--red-ui-text-color-warning, #b36b00)
            );
        }

        .problem.expression {
            color: var(
                --nrwc-error-color,
                var(--red-ui-text-color-error, #c00)
            );
        }

        .description {
            margin: 2px 0 0;
            font-size: 0.85em;
            opacity: 0.8;
        }

        .section-description {
            margin-left: 104px;
        }

        @media (max-width: 480px) {
            .line {
                flex-direction: column;
                gap: 2px;
            }

            .name {
                flex-basis: auto;
            }

            /* beside the label, at the row's edge, instead of under the control */
            .line {
                position: relative;
            }

            .tick {
                position: absolute;
                top: 0;
                right: 0;
            }

            .body {
                width: 100%;
            }

            .section-description {
                margin-left: 0;
            }
        }
    `;

    @property({ attribute: false }) schema: FieldSection[] = [];
    /** Translated labels, which replace the schema's own when they arrive. */
    @property({ attribute: false }) labels?: FieldLabels;
    @property({ attribute: false }) value: FieldValue = {};
    @property({ attribute: 'server-id' }) serverId = '';
    /** The entities the targets name, for suggestions. */
    @property({ attribute: false }) entityIds: readonly string[] = [];
    /**
     * Whether every target is fixed, so `entityIds` is all there is to filter
     * the fields by. Left off, every field shows.
     */
    @property({ type: Boolean, attribute: 'targets-fixed' })
    targetsFixed = false;

    /**
     * The keys the node's data sets. Each field they override is marked, and
     * a required one counts as covered.
     */
    @property({ attribute: false }) dataKeys: readonly string[] = [];

    private _unsubscribe?: () => void;
    private _problems: FieldProblem[] = [];
    private _reported = '[]';

    override connectedCallback(): void {
        super.connectedCallback();
        this._subscribe();
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._unsubscribe?.();
        this._unsubscribe = undefined;
    }

    private _subscribe(): void {
        this._unsubscribe?.();
        this._unsubscribe = undefined;
        const source = getHaDataSource();
        if (!this.serverId || !source) return;
        const unsubscribes = SUGGESTION_KINDS.map((kind) =>
            source.subscribe(this.serverId, kind, () => this.requestUpdate()),
        );
        this._unsubscribe = () => unsubscribes.forEach((stop) => stop());
    }

    private _labelled: FieldSection[] = [];

    protected override willUpdate(changed: PropertyValues): void {
        if (changed.has('schema') || changed.has('labels')) {
            this._labelled = applyLabels(this.schema, this.labels);
        }
        if (changed.has('serverId') && this.isConnected) this._subscribe();
        this._problems = this._findProblems();
    }

    /** `undefined` for a selector with nothing to suggest from: a plain box. */
    private _suggestions(field: FieldDef): Suggestion[] | undefined {
        return fieldSuggestions(
            suggestConfig(field.selector),
            this.entityIds,
            (kind) =>
                this.serverId
                    ? getHaDataSource()?.get(this.serverId, kind)
                    : undefined,
        );
    }

    /** The fields no targeted entity supports; none until the data is in. */
    private _unsupported(): ReadonlySet<string> {
        const none = new Set<string>();
        if (!this.targetsFixed) return none;
        const entities = getHaDataSource()?.get(this.serverId, 'entities');
        if (!entities) return none;
        for (const section of this._labelled) {
            for (const field of section.fields) {
                if (!fieldSupported(field, this.entityIds, entities)) {
                    none.add(field.name);
                }
            }
        }
        return none;
    }

    private _remembered = new Map<string, Remembered>();
    private _focusName?: string;

    protected override updated(_changed: PropertyValues): void {
        this._reportProblems();
        if (!this._focusName) return;
        const name = this._focusName;
        this._focusName = undefined;
        const control = Array.from(
            this.renderRoot.querySelectorAll<HTMLElement>('[data-control]'),
        ).find((el) => el.dataset.control === name);
        control?.focus();
    }

    private _findProblems(): FieldProblem[] {
        const hidden = new Set(
            [...this._unsupported()].filter((name) => !(name in this.value)),
        );
        return fieldProblems(this._labelled, this.value, {
            dataKeys: this.dataKeys,
            hidden,
        });
    }

    private _reportProblems(): void {
        const key = JSON.stringify(this._problems);
        if (key === this._reported) return;
        this._reported = key;
        this.dispatchEvent(
            new CustomEvent('validity-change', {
                detail: { problems: this._problems },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private _memory(name: string): Remembered {
        let memory = this._remembered.get(name);
        if (!memory) {
            memory = {};
            this._remembered.set(name, memory);
        }
        return memory;
    }

    /** Changes the value, which only the user does. */
    private _emit(value: FieldValue): void {
        this.value = value;
        this.dispatchEvent(
            new CustomEvent('change', {
                detail: { value },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private _setEntry(name: string, entry: FieldEntry): void {
        this._emit(withEntry(this.value, name, entry));
    }

    /** What ticking a field brings back: its last entry, else a fresh one. */
    private _untickedEntry(field: FieldDef): FieldEntry {
        return this._memory(field.name).unticked ?? startingEntry(field);
    }

    private _toggle(field: FieldDef, included: boolean): void {
        const memory = this._memory(field.name);
        if (included) {
            this._setEntry(field.name, this._untickedEntry(field));
        } else {
            memory.unticked = this.value[field.name];
            this._emit(withoutEntry(this.value, field.name));
        }
    }

    private _toSource(field: FieldDef, source: string): void {
        const current = this.value[field.name];
        const memory = this._memory(field.name);
        this._focusName = field.name;
        if (source === FIXED_VALUE) {
            this._setEntry(field.name, memory.fixed ?? startingEntry(field));
            return;
        }
        if (current?.type === FIXED_VALUE || !current) {
            memory.fixed = current;
        }
        this._setEntry(field.name, { type: source, value: '' });
    }

    private _onFixed(field: FieldDef, value: unknown, number = false): void {
        if (number || fieldKind(field.selector) === 'number') {
            if (value === '' || value === undefined) {
                // an empty number box is not a number to send
                if (field.required) {
                    this._emit(withoutEntry(this.value, field.name));
                }
                return;
            }
            value = Number(value);
            if (Number.isNaN(value)) return;
        }
        this._setEntry(field.name, { type: FIXED_VALUE, value });
    }

    private _renderWidget(field: FieldDef, entry: FieldEntry | undefined) {
        // a field with no entry shows what Home Assistant applies
        const value = entry ? entry.value : field.default;
        switch (fieldKind(field.selector)) {
            case 'boolean':
                return html`<ha-ws-checkbox
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .checked=${value === true}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-checkbox>`;
            case 'number': {
                const { step, unit } = numberConfig(field.selector);
                const { min, max } = fieldRange(field.selector);
                return html`<ha-ws-number-field
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .min=${min}
                    .max=${max}
                    .step=${step ?? 'any'}
                    .placeholder=${rangeText({ min, max })}
                    .unit=${field.suffix ?? unit ?? ''}
                    .value=${(value ?? '') as string | number}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-number-field>`;
            }
            case 'select': {
                const items: NRSelectItem[] = selectOptions(field.selector);
                // unticked, show the option ticking would pick; a source
                // entry has no option to show
                const shown = entry ?? this._untickedEntry(field);
                const picked =
                    shown.type === FIXED_VALUE
                        ? shown.value
                        : startingValue(field);
                return html`<ha-ws-select
                    data-control=${field.name}
                    .label=${field.label}
                    .items=${items}
                    .value=${String(picked ?? '')}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-select>`;
            }
            case 'combobox': {
                const items: NRSelectItem[] = selectOptions(field.selector);
                return html`<ha-ws-combobox
                    data-control=${field.name}
                    .label=${field.label}
                    .chevron=${items.length > 0}
                    .search=${(query: string) =>
                        items.filter((item) =>
                            item.label
                                .toLowerCase()
                                .includes(query.toLowerCase()),
                        )}
                    .value=${String(value ?? '')}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-combobox>`;
            }
            case 'entity': {
                const { multiple, domain, filters, include, exclude } =
                    entityConfig(field.selector);
                return html`<ha-ws-entity-selector
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .serverId=${this.serverId}
                    .multiple=${multiple}
                    .domain=${domain}
                    .filters=${filters}
                    .include=${include}
                    .exclude=${exclude}
                    .value=${(value ?? (multiple ? [] : '')) as string}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-entity-selector>`;
            }
            case 'date':
            case 'time':
            case 'datetime':
                return html`<ha-ws-datetime-field
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .kind=${
                        fieldKind(field.selector) as
                            'date' | 'time' | 'datetime'
                    }
                    .value=${value}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-datetime-field>`;
            case 'duration': {
                const { enableDay, enableMillisecond, allowNegative } =
                    durationConfig(field.selector);
                return html`<ha-ws-duration-field
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .enableDay=${enableDay}
                    .enableMillisecond=${enableMillisecond}
                    .allowNegative=${allowNegative}
                    .value=${value}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-duration-field>`;
            }
            case 'color':
                return html`<ha-ws-color-field
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .value=${value}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-color-field>`;
            case 'color_temp': {
                const mired = colorTempUnit(field.selector) === 'mired';
                const { min, max } = fieldRange(field.selector);
                return html`<ha-ws-number-field
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .min=${min}
                    .max=${max}
                    .step=${1}
                    .placeholder=${rangeText({ min, max })}
                    .unit=${mired ? 'mired' : 'K'}
                    .value=${(value ?? '') as string | number}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value, true)}
                ></ha-ws-number-field>`;
            }
            case 'constant': {
                const constant = constantConfig(field.selector);
                return html`<span
                    class="constant"
                    data-control=${field.name}
                    tabindex="0"
                    >${constant.label ?? String(constant.value)}</span
                >`;
            }
            case 'checkboxes':
                return html`<ha-ws-checkbox-group
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .items=${selectOptions(field.selector)}
                    .value=${value}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-checkbox-group>`;
            case 'area':
            case 'device':
            case 'floor':
            case 'label': {
                const kind = fieldKind(field.selector) as
                    'area' | 'device' | 'floor' | 'label';
                const multiple = isMultiple(field.selector);
                const tag = unsafeStatic(`ha-ws-${kind}-selector`);
                return staticHtml`<${tag}
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .serverId=${this.serverId}
                    .multiple=${multiple}
                    .value=${value ?? (multiple ? [] : '')}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></${tag}>`;
            }
            case 'suggest': {
                const items = this._suggestions(field);
                return html`<ha-ws-property-combobox
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .items=${items}
                    .helper=${nameOf(value, items)}
                    .value=${String(value ?? '')}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-property-combobox>`;
            }
            case 'template':
                return html`<ha-ws-textarea-field
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .value=${String(value ?? '')}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-textarea-field>`;
            case 'media':
                if (isMultiple(field.selector)) {
                    return html`<ha-ws-media-list
                        data-control=${field.name}
                        .label=${field.label}
                        .value=${value}
                        @value-changed=${(e: CustomEvent) =>
                            this._onFixed(field, e.detail.value)}
                    ></ha-ws-media-list>`;
                }
                return html`<ha-ws-media-field
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .value=${value}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-media-field>`;
            case 'structured':
                return html`<ha-ws-structured-field
                    bare
                    .allowString=${acceptsString(field.selector)}
                    data-control=${field.name}
                    .label=${field.label}
                    .value=${value}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-structured-field>`;
            case 'text_list': {
                const { type, prefix, suffix } = textConfig(field.selector);
                return html`<ha-ws-text-list
                    data-control=${field.name}
                    .label=${field.label}
                    .type=${type}
                    .prefix=${prefix ?? ''}
                    .suffix=${suffix ?? ''}
                    .suggest=${suggests(field.selector)}
                    .items=${this._suggestions(field)}
                    .value=${value}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-text-list>`;
            }
            case 'text':
            default: {
                const { type, prefix, suffix } = textConfig(field.selector);
                return html`<ha-ws-text-field
                    bare
                    data-control=${field.name}
                    .label=${field.label}
                    .type=${type}
                    .prefix=${prefix ?? ''}
                    .suffix=${suffix ?? ''}
                    .value=${String(value ?? '')}
                    @value-changed=${(e: CustomEvent) =>
                        this._onFixed(field, e.detail.value)}
                ></ha-ws-text-field>`;
            }
        }
    }

    private _renderSourceButton(field: FieldDef) {
        const items: NRSelectItem[] = [
            {
                value: FIXED_VALUE,
                label: t(SOURCE_LABELS[FIXED_VALUE]),
                icon: FA_ICONS.exchange,
            },
            ...DYNAMIC_SOURCES.map((source) => ({
                value: source,
                label: t(SOURCE_LABELS[source]),
            })),
        ];
        return html`<ha-ws-select
            hide-arrow
            .label=${`${field.label}: ${t('fieldForm.source.label')}`}
            .items=${items}
            .value=${FIXED_VALUE}
            @value-changed=${(e: CustomEvent) =>
                this._toSource(field, e.detail.value)}
        ></ha-ws-select>`;
    }

    private _renderDynamic(field: FieldDef, entry: FieldEntry) {
        const types: (string | TypedInputType)[] = [
            ...(fieldKind(field.selector)
                ? [
                      {
                          value: FIXED_VALUE,
                          label: t(SOURCE_LABELS[FIXED_VALUE]),
                          hasValue: false,
                      },
                  ]
                : []),
            'msg',
            'flow',
            'global',
            'env',
            JSONATA,
        ];
        return html`<ha-ws-typed-input
            data-control=${field.name}
            style="flex: 1 1 0"
            .label=${field.label}
            .types=${types}
            .type=${entry.type}
            .value=${String(entry.value ?? '')}
            @value-changed=${(e: CustomEvent) => {
                const { type, value } = e.detail as {
                    type: string;
                    value: string;
                };
                if (type === FIXED_VALUE) {
                    this._toSource(field, FIXED_VALUE);
                    return;
                }
                if (entry.type !== type) this._focusName = field.name;
                this._setEntry(field.name, { type, value });
            }}
        ></ha-ws-typed-input>`;
    }

    private _renderControl(field: FieldDef) {
        const entry = this.value[field.name];
        const kind = fieldKind(field.selector);
        if (entry && entry.type !== FIXED_VALUE) {
            return this._renderDynamic(field, entry);
        }
        if (kind) {
            return html`<div class="widget">
                    ${this._renderWidget(field, entry)}
                </div>
                ${this._renderSourceButton(field)}`;
        }
        // no field kind: a field with no entry starts on JSONata
        return this._renderDynamic(field, entry ?? startingEntry(field));
    }

    private _isStacked(field: FieldDef): boolean {
        const kind = fieldKind(field.selector);
        const entry = this.value[field.name];
        if (entry && entry.type !== FIXED_VALUE) return false;
        return (
            (kind === 'text_list' ||
                kind === 'entity' ||
                kind === 'area' ||
                kind === 'device' ||
                kind === 'floor' ||
                kind === 'label') &&
            isMultiple(field.selector)
        );
    }

    private _renderField(field: FieldDef, unsupported: boolean) {
        const included = field.name in this.value;
        const checkbox = hasIncludeCheckbox(field);
        const showControl = !checkbox || included;
        return html`<div class="field">
            <div class="line">
                <div class="name">
                    <label for=${checkbox ? `include-${field.name}` : nothing}
                        >${field.label}</label
                    >${
                        field.required
                            ? html`<span class="star" aria-hidden="true">*</span
                                  ><span class="sr-only"
                                      >${t('fieldForm.requiredMark')}</span
                                  >`
                            : nothing
                    }
                </div>
                <div class="body">
                    <div class="row">
                        ${
                            checkbox
                                ? html`<div class="tick">
                                      <input
                                          type="checkbox"
                                          id=${`include-${field.name}`}
                                          aria-label=${t('fieldForm.include', {
                                              name: field.label,
                                          })}
                                          .checked=${included}
                                          @change=${(e: Event) =>
                                              this._toggle(
                                                  field,
                                                  (e.target as HTMLInputElement)
                                                      .checked,
                                              )}
                                      />
                                  </div>`
                                : nothing
                        }
                        <div
                            class="control ${showControl ? '' : 'off'} ${
                                this._isStacked(field) ? 'stacked' : ''
                            }"
                            ?inert=${!showControl}
                        >
                            ${this._renderControl(field)}
                        </div>
                    </div>
                    ${
                        unsupported
                            ? html`<div class="description unsupported">
                                  ${t('fieldForm.unsupported')}
                              </div>`
                            : nothing
                    }
                    ${
                        dataSets(this.dataKeys, field)
                            ? html`<div class="description set-in-data">
                                  ${t('fieldForm.setInData')}
                              </div>`
                            : nothing
                    }
                    ${this._problems
                        // a missing required value is marked by the label's asterisk
                        .filter(
                            (problem) =>
                                problem.name === field.name &&
                                problem.kind !== 'required',
                        )
                        .map(
                            (problem) =>
                                html`<div
                                    class="problem ${problem.kind}"
                                    role=${
                                        problem.kind === 'expression'
                                            ? 'alert'
                                            : nothing
                                    }
                                >
                                    ${problem.message}
                                </div>`,
                        )}
                    ${
                        field.description
                            ? html`<div class="description">
                                  ${field.description}
                              </div>`
                            : nothing
                    }
                </div>
            </div>
        </div>`;
    }

    private _renderSection(
        section: FieldSection,
        unsupported: ReadonlySet<string>,
    ) {
        // a field the targets don't support stays only while it is included
        const shown = section.fields.filter(
            (field) => !unsupported.has(field.name) || field.name in this.value,
        );
        if (!shown.length) return nothing;
        const fields = shown.map((field) =>
            this._renderField(field, unsupported.has(field.name)),
        );
        if (!section.label) return fields;
        return html`<details ?open=${sectionIsOpen(section, this.value)}>
            <summary>${section.label}</summary>
            ${
                section.description
                    ? html`<div class="description section-description">
                          ${section.description}
                      </div>`
                    : nothing
            }
            ${fields}
        </details>`;
    }

    override render() {
        const unsupported = this._unsupported();
        return html`${this._labelled.map((section) =>
            this._renderSection(section, unsupported),
        )}`;
    }
}

defineElement('ha-ws-field-form', HaFieldForm);
