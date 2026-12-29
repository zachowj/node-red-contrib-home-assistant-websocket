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

import { getHaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import { ICON_STYLES, renderIcon } from '../../utils/icons.js';
import {
    COMPANION_RELEASES_URL,
    compareVersion,
} from '../../utils/integration.js';
import { isValidObjectId, slugify } from '../../utils/object-id.js';
import { ServerDataController } from '../../utils/server-data.js';
import { t } from '../../utils/translate.js';
import { upgradeProperties } from '../../utils/value-element.js';
import { entityConfigOptions } from './fields/index.js';
import type {
    EntityConfigOption,
    EntityConfigOptionType,
} from './fields/types.js';

/** An entry of an entity config's `haConfig`. */
export interface EntityConfigEntry {
    property: string;
    value: string | number | string[];
}

// First companion release that reads object_id (the Entity ID field of an
// entity config) from the discovery config
const ENTITY_ID_MIN_INTEGRATION_VERSION = '5.2.0';

const label = (key: string, args?: Record<string, string>) =>
    t(`entityConfigForm.${key}`, args);

/** How a field of one type shows, and what `value` has for it. */
interface FieldKind {
    /** `undefined` leaves the field out. */
    read(field: EntityConfigOption): EntityConfigEntry['value'] | undefined;
    render(field: EntityConfigOption): TemplateResult;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** What a `datetime-local` input shows for a stored ISO string. */
function toDateInput(stored: unknown): string {
    const date = new Date(stored ? String(stored) : NaN);
    if (Number.isNaN(date.getTime())) return '';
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
 * The options of an entity config of `entityType`, one row per option, with
 * the options, their labels and their choices built in. `value` is the
 * `haConfig` list: an entry per option, in the order of the rows, with numbers
 * as numbers or `''` and dates as ISO strings, a blank date left out. What the
 * user hasn't edited reads back as it was set, unknown select values and units
 * included; an option `value` lacks reads as what its row shows.
 *
 * A change of `entityType` drops the unsaved edits. A change of the device
 * class by the user puts the unit of measurement back to the stored one, or to
 * the class's first unit.
 *
 * Under the entity ID, a hint says so while the companion integration of the
 * server `serverId` is too old to use one.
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

    /** Values changed at runtime, by option id. */
    @property({ attribute: false }) runtimeValues: Record<string, unknown> = {};

    @property({ attribute: 'server-id' }) serverId = '';

    private _entityType = '';
    private _options: EntityConfigOption[] = [];
    private _stored: EntityConfigEntry[] = [];
    /** What the user has entered, by option id. */
    private _edits = new Map<string, string | string[]>();
    /** The default of a list, kept so that its rows aren't rebuilt. */
    private _defaults = new WeakMap<EntityConfigOption, string[]>();

    constructor() {
        super();
        upgradeProperties(this, 'entityType', 'value');
        this.addController(
            new ServerDataController(this, ['integrationVersion']),
        );
    }

    // Plain accessors: Lit would re-apply reactive ones set before the element
    // was defined only at the first update
    get entityType(): string {
        return this._entityType;
    }

    set entityType(entityType: string) {
        if (entityType === this._entityType) return;
        this._entityType = entityType;
        this._options = entityConfigOptions(entityType);
        this._edits.clear();
        this.requestUpdate();
    }

    get value(): EntityConfigEntry[] {
        return this._options.flatMap((field) => {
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

    private _read(field: EntityConfigOption) {
        return this._kind(field).read(field);
    }

    private _selected(field: EntityConfigOption): string {
        const value = String(
            this._edits.get(field.id) ?? this._storedValue(field.id) ?? '',
        );
        const values = Array.isArray(field.values) ? field.values : [];
        // an unknown value is kept, a missing one is the first
        return value === '' && !values.includes('') ? (values[0] ?? '') : value;
    }

    /** The units of the selected device class; `undefined` takes any. */
    private _units(field: EntityConfigOption): string[] | undefined {
        const deviceClass = this._options.find((f) => f.id === 'device_class');
        if (!deviceClass || Array.isArray(field.values)) return undefined;
        const selected = this._selected(deviceClass);
        return (selected && field.values?.[selected]) || undefined;
    }

    private _unit(field: EntityConfigOption): string {
        const edit = this._edits.get(field.id);
        const value = String(edit ?? this._storedValue(field.id) ?? '');
        const units = this._units(field);
        if (!units || units.includes(value)) return value;
        // a stored unit is kept while the device class is the stored one
        const asStored = !this._edits.has('device_class');
        return asStored && value ? value : (units[0] ?? '');
    }

    private _list(field: EntityConfigOption): string[] {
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
        field: EntityConfigOption,
        value: unknown,
        type = 'text',
    ) {
        return html`<ha-ws-text-field
            .label=${label(field.id)}
            .type=${type}
            autocomplete="off"
            .value=${live(String(value))}
            @value-changed=${(e: CustomEvent) => this._onInput(field.id, e)}
        ></ha-ws-text-field>`;
    }

    private _renderSelect(
        field: EntityConfigOption,
        value: string,
        values: string[],
    ) {
        const name = label(field.id);
        return html`<ha-ws-compound-field .label=${name}>
            <ha-ws-select
                .label=${name}
                .items=${values.map((v) => ({
                    value: v,
                    // units show as they are
                    label:
                        v && field.type === 'select'
                            ? label(`${field.id}_options.${v}`)
                            : v,
                }))}
                .value=${live(value)}
                @value-changed=${(e: CustomEvent) => this._onInput(field.id, e)}
            ></ha-ws-select>
        </ha-ws-compound-field>`;
    }

    /** Whether the companion is too old to use an entity ID. */
    private _isCompanionTooOld() {
        const current = getHaDataSource()?.get(
            this.serverId,
            'integrationVersion',
        );
        return (
            !!current &&
            !compareVersion(ENTITY_ID_MIN_INTEGRATION_VERSION, current)
        );
    }

    private _renderObjectId(field: EntityConfigOption) {
        const value = String(this._read(field));
        const name = this._options.find((f) => f.id === 'name');
        return html`<ha-ws-text-field
                .label=${label(field.id)}
                .helper=${label('objectIdHelp')}
                .prefix=${`${this.entityType}.`}
                .placeholder=${slugify(String((name && this._read(name)) ?? ''))}
                .markInvalid=${!isValidObjectId(value)}
                autocomplete="off"
                .value=${live(value)}
                @value-changed=${(e: CustomEvent) => this._onInput(field.id, e)}
            ></ha-ws-text-field>
            ${
                // never blocks saving: older companions only ignore the ID
                value !== '' && this._isCompanionTooOld()
                    ? html`<ha-ws-alert>
                          <span
                              >${label('companionAlert', {
                                  version: ENTITY_ID_MIN_INTEGRATION_VERSION,
                              })}</span
                          ><br />
                          <a
                              href=${COMPANION_RELEASES_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              >${t('common.companionReleases')}
                              ${renderIcon(FA_ICONS.externalLink)}</a
                          >
                      </ha-ws-alert>`
                    : nothing
            }`;
    }

    private _renderList(field: EntityConfigOption) {
        return html`<ha-ws-editable-list
            sortable
            .label=${label(field.id)}
            .value=${this._list(field)}
            .createItem=${() => ''}
            .renderItem=${(
                item: string,
                _index: number,
                update: (item: string) => void,
            ) =>
                html`<input
                    type="text"
                    aria-label=${label('option')}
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

    private _datetimeKind(): FieldKind {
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
                        toDateInput(this._storedValue(field.id)),
                    'datetime-local',
                ),
        };
    }

    /** What the user entered, else what is stored. */
    private _entered({ id }: EntityConfigOption) {
        return this._edits.get(id) ?? this._storedValue(id) ?? '';
    }

    private readonly _kinds: Record<EntityConfigOptionType, FieldKind> = {
        datetime: this._datetimeKind(),
        editableList: {
            read: (field) => [...this._list(field)],
            render: (field) => this._renderList(field),
        },
        number: {
            read: ({ id }) =>
                toNumber(this._edits.get(id) ?? this._storedValue(id)),
            render: (field) =>
                html`<ha-ws-number-field
                    .label=${label(field.id)}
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

    private _kind({ type }: EntityConfigOption): FieldKind {
        return this._kinds[type];
    }

    private _renderRuntimeValue({ id }: EntityConfigOption) {
        const value = this.runtimeValues[id];
        if (
            value === undefined ||
            JSON.stringify(value) === JSON.stringify(this._storedValue(id))
        ) {
            return nothing;
        }
        const text = Array.isArray(value) ? value.join(', ') : String(value);
        return html`<div class="runtime">
            ${label('currentValue')} ${text}
        </div>`;
    }

    override render() {
        // keyed by type, so that no row keeps what was typed for another one
        return repeat(
            this._options,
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
