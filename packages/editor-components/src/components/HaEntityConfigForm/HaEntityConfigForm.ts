import '../FormRow/NRCompoundField.js';
import '../FormRow/NRNumberField.js';
import '../FormRow/NRTextField.js';
import '../HaAlert/HaAlert.js';
import '../NREditableList/NREditableList.js';
import '../NRSelect/NRSelect.js';

import {
    css,
    html,
    LitElement,
    nothing,
    type TemplateResult,
    unsafeCSS,
} from 'lit';
import { property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';

import { defineElement } from '../../utils/define-element.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import { ICON_STYLES, renderIcon } from '../../utils/icons.js';
import { isValidObjectId, slugify } from '../../utils/object-id.js';
import { upgradeProperties } from '../../utils/value-element.js';

export type EntityConfigFieldType =
    | 'date'
    | 'datetime'
    | 'editableList'
    | 'number'
    | 'object_id'
    | 'select'
    | 'string'
    | 'unit_of_measurement';

/** One option of an entity type. All texts are already translated. */
export interface EntityConfigField {
    id: string;
    type: EntityConfigFieldType;
    label: string;
    /**
     * A `select`'s values, an `editableList`'s default, or a
     * `unit_of_measurement`'s units per device class, where `null` takes any.
     */
    values?: string[] | Record<string, string[] | null>;
    /** A `select`'s labels by value; a value without one shows as it is. */
    optionLabels?: Record<string, string>;
}

/** An entry of an entity config's `haConfig`. */
export interface EntityConfigEntry {
    property: string;
    value: string | number | string[];
}

export interface EntityConfigLabels {
    /** Before the runtime value shown under a field. */
    currentValue: string;
    objectIdHelp: string;
    companionAlert: string;
    /** The text of the companion hint's link to the releases. */
    releases: string;
    /** Accessible name of a row of an `editableList`. */
    option: string;
}

/** How a field of one type shows, and what `value` has for it. */
interface FieldKind {
    /** `undefined` leaves the field out. */
    read(field: EntityConfigField): EntityConfigEntry['value'] | undefined;
    render(field: EntityConfigField): TemplateResult;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** What a `date` or `datetime-local` input shows for a stored ISO string. */
function toDateInput(stored: unknown, withTime: boolean): string {
    const date = new Date(stored ? String(stored) : NaN);
    if (Number.isNaN(date.getTime())) return '';
    // a date is stored as midnight UTC, a datetime as the local time's instant
    if (!withTime) return date.toISOString().slice(0, 10);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
        date.getDate(),
    )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toNumber(value: unknown) {
    if (value === '' || value === undefined || value === null) return '';
    const number = Number(value);
    return Number.isFinite(number) ? number : String(value);
}

/**
 * The options of an entity config, one row per entry of `options`. `value` is
 * the `haConfig` list: an entry per option, in the order of `options`, with
 * numbers as numbers or `''` and dates as ISO strings, a blank date left out.
 * What the user hasn't edited reads back as it was set, unknown select values
 * and units included; an option `value` lacks reads as what its row shows.
 *
 * A change of `entityType` drops the unsaved edits. A change of the device
 * class by the user puts the unit of measurement back to the stored one, or to
 * the class's first unit.
 *
 * Tag: `<ha-ws-entity-config-form>`
 *
 * @fires change - `{value}` on user input only
 */
export class HaEntityConfigForm extends LitElement {
    static override styles = [
        unsafeCSS(ICON_STYLES),
        css`
            :host {
                display: block;
            }

            .field {
                margin-bottom: 12px;
            }

            .field > ha-ws-text-field,
            .field > ha-ws-number-field,
            .field > ha-ws-compound-field {
                margin-bottom: 0;
            }

            ha-ws-select {
                flex: 1;
            }

            ha-ws-alert {
                margin: 6px 0 0;
            }

            ha-ws-alert a {
                color: inherit;
            }

            .runtime {
                margin-top: 6px;
                color: var(--nrwc-text-color-secondary, #888);
                font-family: var(--nrwc-font-family, sans-serif);
                font-size: 12px;
                overflow-wrap: anywhere;
            }
        `,
    ];

    @property({ attribute: false }) options: EntityConfigField[] = [];
    /** Values changed at runtime, by option id. */
    @property({ attribute: false }) runtimeValues: Record<string, unknown> = {};
    /** Whether the companion is too old to use an entity ID. */
    @property({ type: Boolean, attribute: 'companion-hint' })
    companionHint = false;

    @property({ attribute: false }) labels: EntityConfigLabels = {
        currentValue: '',
        objectIdHelp: '',
        companionAlert: '',
        releases: '',
        option: '',
    };

    /** Where the companion hint links to; without it there is no link. */
    @property({ attribute: 'releases-url' }) releasesUrl = '';

    private _entityType = '';
    private _stored: EntityConfigEntry[] = [];
    /** What the user has entered, by option id. */
    private _edits = new Map<string, string | string[]>();
    /** The default of a list, kept so that its rows aren't rebuilt. */
    private _defaults = new WeakMap<EntityConfigField, string[]>();

    constructor() {
        super();
        upgradeProperties(this, 'entityType', 'value');
    }

    // Plain accessors: Lit would re-apply reactive ones set before the element
    // was defined only at the first update
    get entityType(): string {
        return this._entityType;
    }

    set entityType(entityType: string) {
        if (entityType === this._entityType) return;
        this._entityType = entityType;
        this._edits.clear();
        this.requestUpdate();
    }

    get value(): EntityConfigEntry[] {
        return this.options.flatMap((field) => {
            const value = this._read(field);
            return value === undefined ? [] : [{ property: field.id, value }];
        });
    }

    set value(value: EntityConfigEntry[]) {
        this._stored = Array.isArray(value) ? value : [];
        this._edits.clear();
        this.requestUpdate();
    }

    private _storedValue(id: string) {
        return this._stored.find((c) => c.property === id)?.value;
    }

    private _read(field: EntityConfigField) {
        return this._kind(field).read(field);
    }

    private _selected(field: EntityConfigField): string {
        const value = String(
            this._edits.get(field.id) ?? this._storedValue(field.id) ?? '',
        );
        const values = Array.isArray(field.values) ? field.values : [];
        // an unknown value is kept, a missing one is the first
        return value === '' && !values.includes('') ? (values[0] ?? '') : value;
    }

    /** The units of the selected device class; `undefined` takes any. */
    private _units(field: EntityConfigField): string[] | undefined {
        const deviceClass = this.options.find((f) => f.id === 'device_class');
        if (!deviceClass || Array.isArray(field.values)) return undefined;
        const selected = this._selected(deviceClass);
        return (selected && field.values?.[selected]) || undefined;
    }

    private _unit(field: EntityConfigField): string {
        const edit = this._edits.get(field.id);
        const value = String(edit ?? this._storedValue(field.id) ?? '');
        const units = this._units(field);
        if (!units || units.includes(value)) return value;
        // a stored unit is kept while the device class is the stored one
        const asStored = !this._edits.has('device_class');
        return asStored && value ? value : (units[0] ?? '');
    }

    private _list(field: EntityConfigField): string[] {
        const value = this._edits.get(field.id) ?? this._storedValue(field.id);
        if (Array.isArray(value)) return value;
        let fallback = this._defaults.get(field);
        if (!fallback) {
            fallback = Array.isArray(field.values) ? [...field.values] : [];
            this._defaults.set(field, fallback);
        }
        return fallback;
    }

    private _edit(id: string, value: string | string[]) {
        this._edits.set(id, value);
        // the unit goes back to the stored one
        if (id === 'device_class') this._edits.delete('unit_of_measurement');
        this.requestUpdate();
        this.dispatchEvent(
            new CustomEvent('change', {
                detail: { value: this.value },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private _onInput(id: string, event: CustomEvent<{ value: unknown }>) {
        event.stopPropagation();
        this._edit(id, String(event.detail.value));
    }

    private _renderText(
        field: EntityConfigField,
        value: unknown,
        type = 'text',
    ) {
        return html`<ha-ws-text-field
            .label=${field.label}
            .type=${type}
            autocomplete="off"
            .value=${live(String(value))}
            @value-changed=${(e: CustomEvent) => this._onInput(field.id, e)}
        ></ha-ws-text-field>`;
    }

    private _renderSelect(
        field: EntityConfigField,
        value: string,
        values: string[],
    ) {
        return html`<ha-ws-compound-field .label=${field.label}>
            <ha-ws-select
                .label=${field.label}
                .items=${values.map((v) => ({
                    value: v,
                    label: field.optionLabels?.[v] ?? v,
                }))}
                .value=${live(value)}
                @value-changed=${(e: CustomEvent) => this._onInput(field.id, e)}
            ></ha-ws-select>
        </ha-ws-compound-field>`;
    }

    private _renderObjectId(field: EntityConfigField) {
        const value = String(this._read(field));
        const name = this.options.find((f) => f.id === 'name');
        return html`<ha-ws-text-field
                .label=${field.label}
                .helper=${this.labels.objectIdHelp}
                .prefix=${`${this.entityType}.`}
                .placeholder=${slugify(String((name && this._read(name)) ?? ''))}
                .markInvalid=${!isValidObjectId(value)}
                autocomplete="off"
                .value=${live(value)}
                @value-changed=${(e: CustomEvent) => this._onInput(field.id, e)}
            ></ha-ws-text-field>
            ${
                // never blocks saving: older companions only ignore the ID
                this.companionHint && value !== ''
                    ? html`<ha-ws-alert>
                          <span>${this.labels.companionAlert}</span>
                          ${
                              this.releasesUrl
                                  ? html`<br />
                                        <a
                                            href=${this.releasesUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            >${this.labels.releases}
                                            ${renderIcon(
                                                FA_ICONS.externalLink,
                                            )}</a
                                        >`
                                  : nothing
                          }
                      </ha-ws-alert>`
                    : nothing
            }`;
    }

    private _renderList(field: EntityConfigField) {
        return html`<ha-ws-editable-list
            sortable
            .label=${field.label}
            .value=${this._list(field)}
            .createItem=${() => ''}
            .renderItem=${(
                item: string,
                _index: number,
                update: (item: string) => void,
            ) =>
                html`<input
                    type="text"
                    aria-label=${this.labels.option}
                    .value=${item}
                    @input=${(event: Event) =>
                        update((event.target as HTMLInputElement).value)}
                />`}
            @change=${(e: CustomEvent<{ value: string[] }>) => {
                e.stopPropagation();
                this._edit(field.id, e.detail.value);
            }}
        ></ha-ws-editable-list>`;
    }

    /** A `date`, or with `withTime` a `datetime`. */
    private _dateKind(withTime: boolean): FieldKind {
        return {
            read: ({ id }) => {
                const edit = this._edits.get(id);
                if (edit === undefined) {
                    return this._storedValue(id) || undefined;
                }
                const date = new Date(edit as string);
                return Number.isNaN(date.getTime())
                    ? undefined
                    : date.toISOString();
            },
            render: (field) =>
                this._renderText(
                    field,
                    this._edits.get(field.id) ??
                        toDateInput(this._storedValue(field.id), withTime),
                    withTime ? 'datetime-local' : 'date',
                ),
        };
    }

    /** What the user entered, else what is stored. */
    private _entered({ id }: EntityConfigField) {
        return this._edits.get(id) ?? this._storedValue(id) ?? '';
    }

    private readonly _kinds: Record<EntityConfigFieldType, FieldKind> = {
        date: this._dateKind(false),
        datetime: this._dateKind(true),
        editableList: {
            read: (field) => [...this._list(field)],
            render: (field) => this._renderList(field),
        },
        number: {
            read: ({ id }) =>
                toNumber(this._edits.get(id) ?? this._storedValue(id)),
            render: (field) =>
                html`<ha-ws-number-field
                    .label=${field.label}
                    .value=${
                        this._edits.get(field.id) ??
                        String(this._storedValue(field.id) ?? '')
                    }
                    @value-changed=${(e: CustomEvent) =>
                        this._onInput(field.id, e)}
                ></ha-ws-number-field>`,
        },
        object_id: {
            read: (field) => this._entered(field),
            render: (field) => this._renderObjectId(field),
        },
        select: {
            read: (field) => this._selected(field),
            render: (field) =>
                this._renderSelect(
                    field,
                    this._selected(field),
                    Array.isArray(field.values) ? field.values : [],
                ),
        },
        string: {
            read: (field) => this._entered(field),
            render: (field) => this._renderText(field, this._read(field)),
        },
        unit_of_measurement: {
            read: (field) => this._unit(field),
            render: (field) => {
                const units = this._units(field);
                return units
                    ? this._renderSelect(field, this._unit(field), units)
                    : this._renderText(field, this._unit(field));
            },
        },
    };

    /** A type this form doesn't know is a text. */
    private _kind({ type }: EntityConfigField): FieldKind {
        return this._kinds[type] ?? this._kinds.string;
    }

    private _renderRuntimeValue({ id }: EntityConfigField) {
        const value = this.runtimeValues[id];
        if (
            value === undefined ||
            JSON.stringify(value) === JSON.stringify(this._storedValue(id))
        ) {
            return nothing;
        }
        const text = Array.isArray(value) ? value.join(', ') : String(value);
        return html`<div class="runtime">
            ${this.labels.currentValue} ${text}
        </div>`;
    }

    override render() {
        // keyed by type, so that no row keeps what was typed for another one
        return repeat(
            this.options,
            (field) => `${this.entityType}.${field.id}`,
            (field) =>
                html`<div class="field">
                    <div data-field=${field.id}>
                        ${this._kind(field).render(field)}
                    </div>
                    ${this._renderRuntimeValue(field)}
                </div>`,
        );
    }
}

defineElement('ha-ws-entity-config-form', HaEntityConfigForm);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-entity-config-form': HaEntityConfigForm;
    }
}
