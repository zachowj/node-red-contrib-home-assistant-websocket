import '../FormRow/NRCheckbox.js';
import '../FormRow/NRCompoundField.js';
import '../FormRow/NRNumberField.js';
import '../FormRow/NRTextField.js';
import '../HaFieldForm/HaCheckboxGroup.js';
import '../HaFieldForm/HaTextArea.js';
import '../NRTypedInput/NRTypedInput.js';
import '../NRCombobox/NRCombobox.js';
import '../HaAlert/HaAlert.js';
import '../NRSelect/NRSelect.js';

import { css, html, LitElement, nothing, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';

import { defineElement } from '../../utils/define-element.js';
import { FIXED_VALUE } from '../../utils/field-schema.js';
import {
    focusControl,
    sourceItems,
    sourceTypes,
} from '../../utils/field-sources.js';
import { t } from '../../utils/translate.js';
import { upgradeProperties } from '../../utils/value-element.js';

/** An entry of the field list of a device trigger or action. */
export interface DeviceField {
    name: string;
    /** The older shape; newer fields have a `selector` instead. */
    type?: string;
    selector?: Record<string, unknown>;
    optional?: boolean;
    default?: unknown;
    options?: unknown[];
    valueMin?: number;
    valueMax?: number;
    description?: { suffix?: string };
}

/** A stored capability of a device node. */
export interface DeviceCapability {
    name: string;
    type: string;
    value: unknown;
    unit?: string;
    /**
     * With `typed`, where the value is read from: `value` for the value
     * itself, else `msg`, `flow`, `global`, `env` or `jsonata`.
     */
    valueType?: string;
}

export interface DeviceFieldLabels {
    hours: string;
    minutes: string;
    seconds: string;
    /** The error of a field of a type that has no control. */
    unknownType: (type: string) => string;
    /** The text of the link that reports it. */
    report: string;
}

const ISSUE_URL =
    'https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/new';

/** The selectors with a control; a field with a `type` needs none of this. */
const SELECTORS = ['boolean', 'duration', 'number', 'select', 'text'];

/** The units of a `positive_time_period_dict`, in the order of its select. */
const UNITS = ['seconds', 'minutes', 'hours'] as const;

// HTML's "valid floating-point number", all that a number input gives
const FLOAT = /^-?(\d+|\d*\.\d+)([eE][-+]?\d+)?$/;

const UNIT_SECONDS = { seconds: 1, minutes: 60, hours: 3600 };

/**
 * A `positive_time_period_dict` default, such as `{minutes: 1, seconds: 30}`,
 * as one amount in the smallest unit it uses.
 */
function periodDefault(value: unknown) {
    if (!value || typeof value !== 'object') return undefined;
    const parts = value as Record<string, unknown>;
    const seconds = UNITS.reduce(
        (sum, u) => sum + Number(parts[u] ?? 0) * UNIT_SECONDS[u],
        0,
    );
    const unit = UNITS.find((u) => Number(parts[u])) ?? 'seconds';
    return { value: seconds / UNIT_SECONDS[unit], unit };
}

/** The number that a text box holds. */
const numberIn = (text: string) =>
    text.length && !isNaN(Number(text)) ? Number(text) : undefined;

/** The same for a number input, which gives nothing for other text. */
const numberInNumberInput = (text: string) =>
    FLOAT.test(text) ? Number(text) : undefined;

/** What a range input with whole steps holds for the text. */
function rangeValue(text: string, min: number, max: number): number {
    if (max < min) return min;
    const given = numberInNumberInput(text) ?? min + (max - min) / 2;
    const held = Math.min(Math.max(given, min), max);
    const stepped = min + Math.round(held - min);
    return stepped > max ? stepped - 1 : stepped;
}

/** A select's options, which Home Assistant gives in three shapes. */
function toItems(options: unknown): { value: string; label: string }[] {
    if (!Array.isArray(options)) return [];
    return options.map((option) => {
        if (Array.isArray(option)) {
            return {
                value: String(option[0]),
                label: String(option[1] ?? option[0]),
            };
        }
        if (option && typeof option === 'object' && 'value' in option) {
            const { value, label } = option as {
                value: unknown;
                label?: unknown;
            };
            return { value: String(value), label: String(label ?? value) };
        }
        return { value: String(option), label: String(option) };
    });
}

type Option = { value: string; label: string };

/** `items`, with `value` as its own label if none of them has it. */
const withOption = (items: Option[], value: string) =>
    items.some((i) => i.value === value)
        ? items
        : [...items, { value, label: value }];

/** The values a select starts with, and `options` with any of them added. */
function initialSelection(options: Option[], initial: unknown) {
    const values = (
        initial === undefined || initial === '' ? [] : [initial].flat()
    ).map(String);
    return { values, items: values.reduce(withOption, options) };
}

/** One field: its control, and what `value` has for it. */
interface Row {
    /** `beside` is a control to put on the same line. */
    render(labels: DeviceFieldLabels, beside?: TemplateResult): TemplateResult;
    /** `undefined` leaves the field out. */
    read(): Omit<DeviceCapability, 'name' | 'type'> | undefined;
}

interface RowContext {
    field: DeviceField;
    /** The field's name as a label. */
    label: string;
    stored?: DeviceCapability;
    /** The options of the field's selector. */
    config: Record<string, unknown>;
    /** Call on user input, after changing what `read()` reads. */
    commit: () => void;
    /** Focuses the field's control once it is rendered. */
    focus: () => void;
    /** Whether an optional field with an include box starts ticked. */
    include?: boolean;
}

/** A row of one lib field, or with `beside`, of the field and that. */
function lined(
    { field, label }: RowContext,
    control: (bare: boolean) => TemplateResult,
    beside?: TemplateResult,
) {
    if (!beside) return control(false);
    return html`<ha-ws-compound-field data-field=${field.name} .label=${label}>
        ${control(true)}${beside}
    </ha-ws-compound-field>`;
}

/** A child's event, which must not leave the component, and its value. */
function detailValue<T>(event: Event): T {
    event.stopPropagation();
    return (event as CustomEvent<{ value: T }>).detail.value;
}

function booleanRow(context: RowContext): Row {
    const { field, label, stored, commit } = context;
    let checked = Boolean(
        stored?.value !== undefined ? stored.value : field.default,
    );
    return {
        read: () => ({ value: checked }),
        render: (_labels, beside) =>
            lined(
                context,
                (bare) =>
                    html`<ha-ws-checkbox
                        data-field=${bare ? nothing : field.name}
                        data-control=${field.name}
                        ?bare=${bare}
                        .label=${label}
                        .checked=${live(checked)}
                        @value-changed=${(e: Event) => {
                            checked = detailValue(e);
                            commit();
                        }}
                    ></ha-ws-checkbox>`,
                beside,
            ),
    };
}

function numberRow(context: RowContext): Row {
    const { field, label, stored, config, commit } = context;
    let text = String(stored?.value ?? field.default ?? '');
    const { min, max, step, unit_of_measurement: unit } = config;
    return {
        read: () => {
            const value = numberInNumberInput(text);
            return value === undefined ? undefined : { value };
        },
        render: (_labels, beside) =>
            lined(
                context,
                (bare) =>
                    html`<ha-ws-number-field
                        data-field=${bare ? nothing : field.name}
                        data-control=${field.name}
                        ?bare=${bare}
                        .label=${label}
                        .min=${min as number | undefined}
                        .max=${max as number | undefined}
                        .step=${step as number | undefined}
                        .unit=${String(unit ?? '')}
                        .value=${live(text)}
                        @value-changed=${(e: Event) => {
                            text = String(detailValue(e));
                            commit();
                        }}
                    ></ha-ws-number-field>`,
                beside,
            ),
    };
}

function floatRow(context: RowContext): Row {
    const { field, label, stored, commit } = context;
    let text = String((stored ? stored.value : field.default) ?? '');
    return {
        read: () => {
            const value = numberIn(text);
            return value === undefined ? undefined : { value };
        },
        render: (_labels, beside) =>
            lined(
                context,
                (bare) =>
                    html`<ha-ws-text-field
                        data-field=${bare ? nothing : field.name}
                        data-control=${field.name}
                        ?bare=${bare}
                        .label=${label}
                        .suffix=${field.description?.suffix ?? ''}
                        autocomplete="off"
                        .value=${live(text)}
                        @value-changed=${(e: Event) => {
                            text = detailValue(e);
                            commit();
                        }}
                    ></ha-ws-text-field>`,
                beside,
            ),
    };
}

function periodRow({ field, label, stored, commit }: RowContext): Row {
    const initial = stored ?? periodDefault(field.default);
    let text = String(initial?.value ?? '');
    let unit: string = UNITS.find((u) => u === initial?.unit) ?? 'seconds';
    return {
        read: () => {
            const value = numberIn(text);
            return value === undefined ? undefined : { value, unit };
        },
        render: (labels, beside) =>
            html`<ha-ws-compound-field data-field=${field.name} .label=${label}>
                <input
                    type="text"
                    data-control=${field.name}
                    autocomplete="off"
                    aria-label=${label}
                    .value=${live(text)}
                    @input=${(e: Event) => {
                        text = (e.target as HTMLInputElement).value;
                        commit();
                    }}
                />
                <ha-ws-select
                    .label=${t('fieldForm.unit.label')}
                    .items=${UNITS.map((u) => ({ value: u, label: labels[u] }))}
                    .value=${live(unit)}
                    @value-changed=${(e: Event) => {
                        unit = detailValue(e);
                        commit();
                    }}
                ></ha-ws-select>
                ${beside ?? nothing}
            </ha-ws-compound-field>`,
    };
}

function textRow(context: RowContext): Row {
    const { field, label, stored, config, commit } = context;
    let text = String(stored?.value ?? field.default ?? '');
    const suffix = String(config.suffix ?? '');
    const onValue = (e: Event) => {
        text = detailValue(e);
        commit();
    };
    const control = (bare: boolean) =>
        config.multiline
            ? html`<ha-ws-textarea-field
                  data-field=${bare ? nothing : field.name}
                  data-control=${field.name}
                  ?bare=${bare}
                  .label=${label}
                  .helper=${suffix}
                  .value=${live(text)}
                  @value-changed=${onValue}
              ></ha-ws-textarea-field>`
            : html`<ha-ws-text-field
                  data-field=${bare ? nothing : field.name}
                  data-control=${field.name}
                  ?bare=${bare}
                  .label=${label}
                  .suffix=${suffix}
                  autocomplete="off"
                  .value=${live(text)}
                  @value-changed=${onValue}
              ></ha-ws-text-field>`;
    return {
        read: () => (text.length ? { value: text } : undefined),
        render: (_labels, beside) => lined(context, control, beside),
    };
}

function integerRow(context: RowContext): Row {
    const { field, label, stored, commit, include } = context;
    const min = field.valueMin ?? 0;
    const max = field.valueMax ?? 100;
    const required = field.optional === false;
    let included = required || include || stored?.value !== undefined;
    // a stored value stays as it is, also one the slider can't show
    let held: unknown =
        stored?.value ?? rangeValue(String(field.default ?? ''), min, max);
    // the box's own text, which can differ from the slider while being typed
    let text = String(held);

    const hold = (next: unknown) => {
        if (next === held) return;
        held = next;
        commit();
    };
    // while typing, only a number in range is taken: "1" may become "15"
    const onInput = (e: Event) => {
        text = (e.target as HTMLInputElement).value;
        const typed = numberInNumberInput(text);
        if (typed === undefined || typed < min || typed > max) return;
        hold(rangeValue(text, min, max));
    };
    const onChange = (e: Event) => {
        const input = e.target as HTMLInputElement;
        const valid = numberInNumberInput(input.value) !== undefined;
        const next = valid ? rangeValue(input.value, min, max) : held;
        text = input.value = String(next);
        hold(next);
    };

    return {
        read: () => (included ? { value: held } : undefined),
        render: (_labels, beside) =>
            html`<ha-ws-compound-field data-field=${field.name} .label=${label}>
                <input
                    type="checkbox"
                    aria-label=${t('fieldForm.include', { name: label })}
                    ?hidden=${required}
                    .checked=${live(included)}
                    @change=${(e: Event) => {
                        included = (e.target as HTMLInputElement).checked;
                        commit();
                    }}
                />
                <input
                    type="range"
                    data-control=${field.name}
                    aria-label=${label}
                    min=${min}
                    max=${max}
                    ?disabled=${!included}
                    .value=${live(String(held))}
                    @input=${(e: Event) => {
                        text = (e.target as HTMLInputElement).value;
                        hold(Number(text));
                    }}
                />
                <input
                    type="text"
                    class="amount"
                    aria-label=${label}
                    ?disabled=${!included}
                    .value=${live(text)}
                    @input=${onInput}
                    @change=${onChange}
                />
                ${beside ?? nothing}
            </ha-ws-compound-field>`,
    };
}

function durationRow({ field, label, stored, commit }: RowContext): Row {
    const initial = (stored?.value ?? field.default ?? {}) as Record<
        string,
        unknown
    >;
    // the order the boxes are in
    const parts = (['hours', 'minutes', 'seconds'] as const).map((unit) => {
        const text = String(initial[unit] ?? '');
        return { unit, text: FLOAT.test(text) ? text : '' };
    });
    return {
        read: () => {
            const value: Record<string, number> = {};
            for (const { unit, text } of parts) {
                const amount = numberInNumberInput(text);
                if (amount !== undefined) value[unit] = amount;
            }
            return Object.keys(value).length ? { value } : undefined;
        },
        render: (labels, beside) =>
            html`<ha-ws-compound-field data-field=${field.name} .label=${label}>
                ${parts.map(
                    (part) =>
                        html`<input
                                type="number"
                                min="0"
                                class="part"
                                data-control=${field.name}
                                aria-label=${`${label} ${labels[part.unit]}`}
                                .value=${live(part.text)}
                                @input=${(e: Event) => {
                                    part.text = (
                                        e.target as HTMLInputElement
                                    ).value;
                                    commit();
                                }}
                            /><span>${labels[part.unit]}</span>`,
                )}
                ${beside ?? nothing}
            </ha-ws-compound-field>`,
    };
}

function selectRow(context: RowContext): Row {
    const { field, stored, config } = context;
    const options = toItems(config.options ?? field.options);
    const initial = stored?.value ?? field.default;
    if (config.multiple) {
        return multipleSelectRow(context, options, initial);
    }
    if (config.custom_value) return comboboxRow(context, options, initial);

    const { label, commit } = context;
    const blank =
        field.selector && field.optional && field.default === undefined;
    const { values, items } = initialSelection(
        blank ? [{ value: '', label: '' }, ...options] : options,
        initial,
    );
    let selected = values[values.length - 1] ?? items[0]?.value ?? '';
    return {
        read: () => (selected ? { value: selected } : undefined),
        render: (_labels, beside) =>
            html`<ha-ws-compound-field data-field=${field.name} .label=${label}>
                <ha-ws-select
                    data-control=${field.name}
                    .label=${label}
                    .items=${items}
                    .value=${live(selected)}
                    @value-changed=${(e: Event) => {
                        selected = detailValue(e);
                        commit();
                    }}
                ></ha-ws-select>
                ${beside ?? nothing}
            </ha-ws-compound-field>`,
    };
}

/** One value: an option, or any text. */
function comboboxRow(
    { field, label, commit }: RowContext,
    options: { value: string; label: string }[],
    initial: unknown,
): Row {
    let text = String(initial ?? '');
    const search = (query: string) => {
        const needle = query.toLowerCase();
        return options.filter((o) =>
            `${o.label}\n${o.value}`.toLowerCase().includes(needle),
        );
    };
    return {
        read: () => (text ? { value: text } : undefined),
        render: (_labels, beside) =>
            html`<ha-ws-compound-field data-field=${field.name} .label=${label}>
                <ha-ws-combobox
                    data-control=${field.name}
                    .label=${label}
                    .value=${text}
                    .search=${search}
                    .chevron=${options.length > 0}
                    unfiltered
                    @value-changed=${(e: Event) => {
                        text = detailValue(e);
                        commit();
                    }}
                ></ha-ws-combobox>
                ${beside ?? nothing}
            </ha-ws-compound-field>`,
    };
}

/** Any number of options, and with `custom_value` of other values too. */
function multipleSelectRow(
    context: RowContext,
    options: { value: string; label: string }[],
    initial: unknown,
): Row {
    const { field, label, config, commit } = context;
    let { values: ticked, items } = initialSelection(options, initial);
    // in the options' order
    const selected = () =>
        items.map((i) => i.value).filter((v) => ticked.includes(v));

    const add = (input: HTMLInputElement) => {
        const value = input.value.trim();
        if (!value) return;
        input.value = '';
        items = withOption(items, value);
        if (ticked.includes(value)) return;
        ticked = [...ticked, value];
        commit();
    };
    const group = (bare: boolean) =>
        html`<ha-ws-checkbox-group
            data-field=${bare ? nothing : field.name}
            data-control=${field.name}
            ?bare=${bare}
            .label=${label}
            .items=${items}
            .value=${selected()}
            @value-changed=${(e: Event) => {
                ticked = detailValue(e);
                commit();
            }}
        ></ha-ws-checkbox-group>`;

    return {
        read: () => (selected().length ? { value: selected() } : undefined),
        render: (_labels, beside) => {
            if (!config.custom_value) return lined(context, group, beside);
            return html`<ha-ws-compound-field
                data-field=${field.name}
                .label=${label}
            >
                <div class="custom">
                    ${group(true)}
                    <div class="add">
                        <input
                            type="text"
                            aria-label=${label}
                            @keydown=${(e: KeyboardEvent) => {
                                if (e.key !== 'Enter') return;
                                e.preventDefault();
                                add(e.target as HTMLInputElement);
                            }}
                        />
                        <button
                            type="button"
                            aria-label=${t('common.add')}
                            @click=${(e: Event) =>
                                add(
                                    (e.target as HTMLElement)
                                        .previousElementSibling as HTMLInputElement,
                                )}
                        >
                            +
                        </button>
                    </div>
                </div>
                ${beside ?? nothing}
            </ha-ws-compound-field>`;
        },
    };
}

const ROWS: Record<string, (context: RowContext) => Row> = {
    boolean: booleanRow,
    duration: durationRow,
    float: floatRow,
    integer: integerRow,
    number: numberRow,
    positive_time_period_dict: periodRow,
    select: selectRow,
    string: textRow,
    text: textRow,
};

/**
 * A field that reads its value from a source: the row of its fixed value with a
 * button to pick one, or a typed input for what to read.
 */
function sourcedRow(
    context: RowContext,
    create: (context: RowContext) => Row,
): Row {
    const { field, label, stored, commit, focus } = context;
    let source = stored?.valueType ?? FIXED_VALUE;
    const sourced = source !== FIXED_VALUE;
    let expression = sourced ? String(stored?.value ?? '') : '';
    const fixed = create({
        ...context,
        stored: sourced ? undefined : stored,
        include: sourced,
    });

    const choose = (next: string, value: string) => {
        if (next !== source) focus();
        // a source starts empty, not with what another one read
        expression = next === source ? value : '';
        source = next;
        commit();
    };

    return {
        read: () => {
            if (source !== FIXED_VALUE) {
                return { value: expression, valueType: source };
            }
            const read = fixed.read();
            return read && { ...read, valueType: source };
        },
        render: (labels) => {
            if (source === FIXED_VALUE) {
                return fixed.render(
                    labels,
                    html`<ha-ws-select
                        class="source"
                        hide-arrow
                        .label=${`${label}: ${t('fieldForm.source.label')}`}
                        .items=${sourceItems()}
                        .value=${FIXED_VALUE}
                        @value-changed=${(e: Event) =>
                            choose(detailValue(e), '')}
                    ></ha-ws-select>`,
                );
            }
            return html`<ha-ws-compound-field
                data-field=${field.name}
                .label=${label}
            >
                <ha-ws-typed-input
                    data-control=${field.name}
                    .label=${label}
                    .types=${sourceTypes()}
                    .type=${source}
                    .value=${expression}
                    @value-changed=${(e: Event) => {
                        e.stopPropagation();
                        const { type, value } = (
                            e as CustomEvent<{ type: string; value: string }>
                        ).detail;
                        choose(type, value);
                    }}
                ></ha-ws-typed-input>
            </ha-ws-compound-field>`;
        },
    };
}

function errorRow({ field }: RowContext, kind: string): Row {
    const title = `[Device Node] Unknown extra type: ${kind}`;
    return {
        read: () => undefined,
        render: (labels) =>
            html`<ha-ws-alert data-field=${field.name}>
                <span>${labels.unknownType(kind)}</span> --
                <a
                    href=${`${ISSUE_URL}?title=${encodeURIComponent(title)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    >${labels.report}</a
                >
            </ha-ws-alert>`,
    };
}

/** `group_value` as "Group Value". */
const toLabel = (name: string) =>
    name
        .replace(/_/g, ' ')
        .replace(/(^|\s)\S/g, (start) => start.toUpperCase());

function createRow(
    context: Omit<RowContext, 'config' | 'label'>,
    typed: boolean,
): {
    kind: string;
    row: Row;
} {
    const { field } = context;
    let kind = field.type;
    let config: unknown = field;
    let supported = true;
    if (!kind) {
        const [selector] = Object.keys(field.selector ?? {});
        kind = selector ?? '';
        config = field.selector?.[kind];
        supported = SELECTORS.includes(kind);
        if (selector && !supported) kind = `selector: ${selector}`;
    }
    const full: RowContext = {
        ...context,
        label: toLabel(field.name),
        config: (config ?? {}) as Record<string, unknown>,
    };
    const create = supported ? ROWS[kind] : undefined;
    if (!create) return { kind, row: errorRow(full, kind) };
    if (!typed) return { kind, row: create(full) };
    return { kind, row: sourcedRow(full, create) };
}

/**
 * The extra fields of a device trigger or action, one row per entry of
 * `fields`, Home Assistant's field list. `value` is the node's capabilities:
 * set it to the stored ones, and it reads back as `{name, type, value, unit?}`
 * per field that has a value, in the order of `fields`. A field without a
 * stored value takes its `default`. A stored value is kept until the user
 * changes it, also one outside the field's limits. A field of an unknown type
 * shows an error and is left out.
 *
 * With `typed`, each field has a button beside it to read its value from a
 * message, context, environment variable or JSONata expression instead, and
 * every entry of `value` has a `valueType`.
 *
 * Setting `fields`, `value` or `typed` drops the unsaved edits.
 *
 * Tag: `<ha-ws-device-fields>`
 *
 * @fires change - `{value}` on user input only
 */
export class HaDeviceFields extends LitElement {
    static override styles = css`
        :host {
            display: block;
        }

        ha-ws-alert {
            margin-bottom: 12px;
        }

        ha-ws-select.source {
            flex: none;
            align-self: flex-start;
        }

        /* the source button looks like a typed input's type button */
        ha-ws-select.source::part(button) {
            background: var(--nrwc-background-subtle, #f7f7f7);
        }

        ha-ws-select.source::part(button):hover {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        /* the box in the middle of the line, as the include box is */
        ha-ws-compound-field > ha-ws-checkbox {
            flex: 1;
            padding-top: 8px;
        }

        ha-ws-compound-field > ha-ws-checkbox-group,
        ha-ws-compound-field > ha-ws-number-field,
        ha-ws-compound-field > ha-ws-text-field,
        ha-ws-compound-field > ha-ws-textarea-field,
        ha-ws-typed-input,
        ha-ws-compound-field > input[type='text'],
        ha-ws-compound-field > input[type='range'],
        ha-ws-select:not(.source),
        ha-ws-combobox,
        .part,
        .custom {
            flex: 1;
            min-width: 0;
        }

        /* the box of an integer beside its slider */
        ha-ws-compound-field > input.amount {
            flex: 0 0 calc(5ch + 14px);
            text-align: center;
        }

        ha-ws-compound-field > span {
            align-self: center;
        }

        input[type='checkbox'][hidden] {
            display: none;
        }

        ha-ws-combobox,
        .add input {
            box-sizing: border-box;
            height: 34px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
            background: var(--nrwc-input-background, #fff);
            color: inherit;
            font: inherit;
        }

        ha-ws-combobox:focus-within,
        .add input:focus {
            outline: 0;
            border-color: var(--nrwc-focus-ring-color, rgba(85, 150, 230, 0.8));
        }

        .add {
            display: flex;
            gap: 4px;
        }

        .add input {
            flex: 1;
            min-width: 0;
            padding: 6px;
        }

        .add button {
            min-width: 34px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
            background: var(--nrwc-input-background, #fff);
            color: inherit;
            cursor: pointer;
        }
    `;

    @property({ attribute: false }) labels: DeviceFieldLabels = {
        hours: '',
        minutes: '',
        seconds: '',
        unknownType: () => '',
        report: '',
    };

    private _fields: DeviceField[] = [];
    private _stored: DeviceCapability[] = [];
    private _typed = false;
    private _rows?: { name: string; kind: string; row: Row }[];
    private _focusName?: string;

    constructor() {
        super();
        upgradeProperties(this, 'typed', 'fields', 'value');
    }

    get typed(): boolean {
        return this._typed;
    }

    set typed(typed: boolean) {
        this._typed = typed;
        this._reset();
    }

    // Plain accessors: Lit would re-apply reactive ones set before the element
    // was defined only at the first update
    get fields(): DeviceField[] {
        return this._fields;
    }

    set fields(fields: DeviceField[]) {
        this._fields = Array.isArray(fields) ? fields : [];
        this._reset();
    }

    get value(): DeviceCapability[] {
        return this._build().flatMap(({ name, kind, row }) => {
            const read = row.read();
            return read ? [{ name, type: kind, ...read }] : [];
        });
    }

    set value(value: DeviceCapability[]) {
        this._stored = Array.isArray(value) ? value : [];
        this._reset();
    }

    private _reset() {
        this._rows = undefined;
        this.requestUpdate();
    }

    /** The rows, made once so that they hold the user's edits. */
    private _build() {
        this._rows ??= this._fields.map((field) => ({
            name: field.name,
            ...createRow(
                {
                    field,
                    stored: this._stored.find((c) => c.name === field.name),
                    commit: () => this._commit(),
                    focus: () => (this._focusName = field.name),
                },
                this._typed,
            ),
        }));
        return this._rows;
    }

    private _commit() {
        this.requestUpdate();
        this.dispatchEvent(
            new CustomEvent('change', {
                detail: { value: this.value },
                bubbles: true,
                composed: true,
            }),
        );
    }

    protected override updated() {
        if (!this._focusName) return;
        focusControl(this.renderRoot, this._focusName);
        this._focusName = undefined;
    }

    override render() {
        // keyed by the row object, so new rows get new controls
        return repeat(
            this._build(),
            ({ row }) => row,
            ({ row }) => row.render(this.labels),
        );
    }
}

defineElement('ha-ws-device-fields', HaDeviceFields);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-device-fields': HaDeviceFields;
    }
}
