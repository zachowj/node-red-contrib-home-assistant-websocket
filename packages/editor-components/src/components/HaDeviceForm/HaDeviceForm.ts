import '../FormRow/NRSelectField.js';
import '../HaDeviceFields/HaDeviceFields.js';
import '../HaSelector/HaDeviceSelector.js';

import { css, html, LitElement, nothing } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';

import {
    type DeviceEvent,
    type DeviceField,
    type DeviceKind,
    getHaDataSource,
    type HaDataSource,
    type HaEntity,
    type HaEntityRegistryEntry,
} from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { deviceEventLabel } from '../../utils/device-event-label.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import notify from '../../utils/notify.js';
import { t } from '../../utils/translate.js';
import { upgradeProperties } from '../../utils/value-element.js';
import type { NRSelectField } from '../FormRow/NRSelectField.js';
import type {
    DeviceCapability,
    HaDeviceFields,
} from '../HaDeviceFields/HaDeviceFields.js';

// A load shorter than this shows no spinner, so the tray doesn't flicker
const SPINNER_DELAY_MS = 200;

/** The server field's entry for adding a server. */
const SERVER_ADD = '_ADD_';

const NO_EVENT = '__NONE__';

export interface DeviceFormValue {
    device: string;
    /** `undefined` once the device is cleared. */
    event: DeviceEvent | undefined;
    capabilities: DeviceCapability[];
}

/** What a node stores, whose event and capabilities may be missing. */
export interface DeviceFormStored {
    device?: string;
    event?: unknown;
    capabilities?: DeviceCapability[];
}

/** An icon as the event list takes it: an SVG string, escaped by the DOM. */
function svgIcon(path: string): string {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('ha-icon');
    const shape = document.createElementNS(ns, 'path');
    shape.setAttribute('d', path);
    svg.appendChild(shape);
    return svg.outerHTML;
}

/** Whether `whole` has all that `part` has. */
function contains(whole: unknown, part: unknown): boolean {
    if (whole === part) return true;
    if (
        typeof whole !== 'object' ||
        typeof part !== 'object' ||
        !whole ||
        !part
    ) {
        return false;
    }
    return Object.entries(part).every(
        ([key, value]) =>
            key in whole &&
            contains((whole as Record<string, unknown>)[key], value),
    );
}

/**
 * The part of a device node's editor that comes from its device: the device
 * picker, the list of its triggers or actions (`type`), and that one's extra
 * fields, loaded from the server given as `server-id`. The list is hidden
 * until a device is chosen. A load that takes a while shows a spinner, and a
 * response that a newer load has overtaken is dropped.
 *
 * Set `value` to what the node stores: its event is selected and its
 * capabilities fill the fields. A later change of `server-id` or `type` empties
 * the list and loads again, with the first event selected. `value` reads
 * `{device, event, capabilities}`, and `undefined` until all of it has loaded,
 * or after a failed load: keep what is stored then. Once the user clears the
 * device, its device and event are empty.
 *
 * With `type` "action", each extra field can read its value from a source.
 *
 * Tag: `<ha-ws-device-form>`
 *
 * @fires change - `{value}`, on user input only
 * @fires ha-ws-notify - a load failed
 */
export class HaDeviceForm extends LitElement {
    static override styles = css`
        :host {
            display: block;
        }

        [hidden] {
            display: none !important;
        }

        .event {
            display: flex;
            align-items: flex-start;
        }

        .event ha-ws-select-field {
            flex: 1;
            min-width: 0;
        }

        /* centred on the select's control */
        #ha-device-event-spinner {
            display: flex;
            flex: none;
            align-items: center;
            height: 34px;
            margin-left: 6px;
        }

        #ha-device-event-spinner svg {
            width: 14px;
            height: 14px;
            fill: currentcolor;
            animation: spin 2s infinite linear;
        }

        @keyframes spin {
            to {
                transform: rotate(360deg);
            }
        }
    `;

    /** The device picker's label. */
    @property() label = '';

    /** The event list's label for each type. */
    @property({ attribute: 'trigger-label' }) triggerLabel = '';

    @property({ attribute: 'action-label' }) actionLabel = '';

    @state() private _device = '';
    @state() private _options: { label: string; icon?: string }[] = [];
    @state() private _selected = NO_EVENT;
    @state() private _spinning = false;
    /** The load has answered that the device has no events. */
    @state() private _noEvents = false;

    @query('#event') private _select?: NRSelectField;
    @query('#ha-device-fields') private _fields?: HaDeviceFields;

    private _serverId = '';
    private _type: DeviceKind = 'trigger';
    private _hasValue = false;
    /** The user cleared the device, which is a value to store. */
    private _cleared = false;
    /** The load to make at the next update, with what to restore. */
    private _pending?: DeviceFormStored;
    private _events: DeviceEvent[] = [];
    /** The event whose extra fields are showing. */
    private _loaded?: DeviceEvent;
    // Each call takes a new number, so a response that arrives after a newer
    // call was made is dropped instead of overwriting it.
    private _eventsRequest = 0;
    private _capabilitiesRequest = 0;
    private _newestLoad = 0;
    private _spinnerTimer?: ReturnType<typeof setTimeout>;

    constructor() {
        super();
        upgradeProperties(this, 'type', 'serverId', 'value');
    }

    @property({ attribute: 'server-id' })
    get serverId(): string {
        return this._serverId;
    }

    set serverId(serverId: string) {
        if (serverId === this._serverId) return;
        this._serverId = serverId;
        this._reload();
    }

    @property()
    get type(): DeviceKind {
        return this._type;
    }

    set type(type: DeviceKind) {
        if (type === this._type) return;
        this._type = type;
        this._reload();
    }

    get value(): DeviceFormValue | undefined {
        if (this._cleared) {
            return { device: '', event: undefined, capabilities: [] };
        }
        if (!this._loaded || !this._fields) return undefined;
        return {
            device: this._device,
            event: this._loaded,
            capabilities: this._fields.value,
        };
    }

    set value(stored: DeviceFormStored | undefined) {
        this._hasValue = true;
        this._cleared = false;
        this._device = stored?.device ?? '';
        this._reset();
        this._pending = {
            event: stored?.event,
            capabilities: stored?.capabilities,
        };
        this.requestUpdate();
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._stopSpinner();
    }

    protected override updated(): void {
        const pending = this._pending;
        if (!pending) return;
        this._pending = undefined;
        if (!this._serverId || this._serverId === SERVER_ADD) return;
        this._withSpinner(() =>
            this._updateEvents(
                this._device,
                pending.event,
                pending.capabilities,
            ),
        );
    }

    /** Before the first `value` there is nothing to load again. */
    private _reload(): void {
        this.requestUpdate();
        if (!this._hasValue) return;
        this._reset();
        // a restore still waiting keeps what it has to restore
        this._pending ??= {};
    }

    private _reset(): void {
        this._stopSpinner();
        this._eventsRequest++;
        this._capabilitiesRequest++;
        this._clearEvents();
        this._clearFields();
    }

    private _clearEvents(): void {
        this._events = [];
        this._loaded = undefined;
        this._options = [];
        this._selected = NO_EVENT;
        this._noEvents = false;
    }

    private _clearFields(): void {
        if (this._fields) this._fields.fields = [];
    }

    private _stopSpinner(): void {
        this._newestLoad++;
        clearTimeout(this._spinnerTimer);
        this._spinning = false;
    }

    /** The spinner follows the newest load of events or capabilities. */
    private async _withSpinner(load: () => Promise<void>): Promise<void> {
        this._stopSpinner();
        const current = this._newestLoad;
        this._spinnerTimer = setTimeout(
            () => (this._spinning = true),
            SPINNER_DELAY_MS,
        );
        try {
            await load();
        } finally {
            if (current === this._newestLoad) this._stopSpinner();
        }
    }

    private _notifyFailure(error: unknown, key: string): void {
        const detail = (error as Error | undefined)?.message;
        const text = t(`deviceForm.${key}`);
        notify(this, {
            message: new Error(detail ? `${text} ${detail}` : text),
        });
    }

    private async _updateEvents(
        deviceId: string,
        selected?: unknown,
        capabilities?: DeviceCapability[],
    ): Promise<void> {
        const request = ++this._eventsRequest;
        this._capabilitiesRequest++;
        this._loaded = undefined;
        this._noEvents = false;
        const source = getHaDataSource();
        const serverId = this._serverId;
        const type = this._type;
        if (!deviceId || !source) {
            this._clearEvents();
            this._clearFields();
            return;
        }

        const events = await source
            .deviceEvents(serverId, type, deviceId)
            .catch((error: unknown) => {
                this._notifyFailure(
                    error,
                    type === 'action'
                        ? 'failedToFetchActions'
                        : 'failedToFetchTriggers',
                );
                return [] as DeviceEvent[];
            });
        if (request !== this._eventsRequest) return;

        if (events.length === 0) {
            this._clearEvents();
            this._clearFields();
            this._noEvents = true;
            return;
        }

        // ignore events of another device
        if (events[0].device_id !== this._device) {
            this._noEvents = true;
            return;
        }

        // both are optional: missing ones fall back to raw keys and no icon
        const domains = [
            ...new Set(events.map((event) => event.domain).filter(Boolean)),
        ];
        const [translations, icons] = await Promise.all([
            source.translations(serverId, 'device_automation', domains),
            source.domainIcons(serverId, domains),
        ]);
        // a newer request may have been made meanwhile
        if (request !== this._eventsRequest) return;

        this._events = events;
        this._options = events.map((event) => ({
            label: deviceEventLabel(type, event, translations, {
                entityName: () => this._entityName(source, serverId, event),
                onError: (error) => this._notifyTranslation(error),
            }),
            icon: icons[event.domain] && svgIcon(icons[event.domain]),
        }));

        const index = Math.max(
            events.findIndex((event) => contains(selected, event)),
            0,
        );
        this._selected = String(index);
        await this._updateCapabilities(events[index], capabilities);
    }

    private async _updateCapabilities(
        event: DeviceEvent,
        capabilities: DeviceCapability[] = [],
    ): Promise<void> {
        const request = ++this._capabilitiesRequest;
        this._loaded = undefined;
        const source = getHaDataSource();
        const data: DeviceField[] | undefined = await source
            ?.deviceCapabilities(this._serverId, this._type, event)
            .catch((error: unknown) => {
                this._notifyFailure(error, 'failedToFetchCapabilities');
                return undefined;
            });
        if (request !== this._capabilitiesRequest) return;

        // Without an answer there's nothing to save, so the stored config is
        // kept
        const fields = this._fields;
        if (!data || !fields) {
            this._clearFields();
            return;
        }
        fields.labels = {
            hours: t('common.hours'),
            minutes: t('common.minutes'),
            seconds: t('common.seconds'),
            unknownType: (type) => t('deviceForm.unknownFieldType', { type }),
            report: t('deviceForm.report'),
        };
        // only an action has a message to read a field from
        fields.typed = this._type === 'action';
        fields.value = capabilities;
        fields.fields = data;
        this._loaded = event;
    }

    private _entityName(
        source: HaDataSource,
        serverId: string,
        event: DeviceEvent,
    ): string {
        const unknown = `<${t('deviceForm.unknown')}>`;
        if (!event.entity_id) return unknown;
        // without the data these throw, and the user is told
        const entry = (
            source.get(serverId, 'entityRegistry') as HaEntityRegistryEntry[]
        ).find(({ id }) => id === event.entity_id);
        if (!entry) return unknown;
        if (entry.name) return entry.name;

        const entity = (
            source.get(serverId, 'entities') as Record<string, HaEntity>
        )[entry.entity_id];
        if (entity) {
            const name = entity.attributes?.friendly_name;
            return name === undefined
                ? entity.entity_id.replace(/_/g, ' ')
                : (name ?? '');
        }

        return entry.original_name || entry.entity_id;
    }

    private _notifyTranslation(error: unknown): void {
        const message = document.createElement('p');
        message.textContent = t('deviceForm.eventTranslation', {
            error: JSON.stringify(error),
        });
        notify(this, { message });
    }

    private _emitChange(): void {
        const { value } = this;
        if (!value) return;
        this.dispatchEvent(
            new CustomEvent<{ value: DeviceFormValue }>('change', {
                detail: { value },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private async _onDevice(e: CustomEvent<{ value: string }>) {
        e.stopPropagation();
        this._device = e.detail.value;
        this._cleared = !this._device;
        await this._withSpinner(() => this._updateEvents(this._device));
        this._emitChange();
    }

    private async _onEvent() {
        this._selected = String(this._select?.value);
        const event = this._events[Number(this._selected)];
        if (!event) return;
        await this._withSpinner(() => this._updateCapabilities(event));
        this._emitChange();
    }

    private _onFields(e: Event) {
        e.stopPropagation();
        this._emitChange();
    }

    override render() {
        const action = this._type === 'action';
        const options = this._options.length
            ? this._options
            : [
                  {
                      // blank until the load has answered
                      label: this._noEvents
                          ? t(
                                action
                                    ? 'deviceForm.noActions'
                                    : 'deviceForm.noTriggers',
                            )
                          : '',
                      icon: undefined,
                  },
              ];
        return html`<ha-ws-device-selector
                id="ha-device"
                .label=${this.label}
                .placeholder=${t('deviceForm.chooseDevice')}
                .serverId=${this._serverId}
                .value=${this._device}
                @value-changed=${this._onDevice}
            ></ha-ws-device-selector>
            <div class="event" ?hidden=${!this._device}>
                <ha-ws-select-field
                    id="event"
                    .label=${action ? this.actionLabel : this.triggerLabel}
                    .value=${live(
                        this._options.length ? this._selected : NO_EVENT,
                    )}
                    ?disabled=${!this._options.length}
                    @value-changed=${(e: Event) => e.stopPropagation()}
                    @change=${this._onEvent}
                >
                    ${options.map(
                        (option, index) =>
                            html`<option
                                value=${this._options.length ? index : NO_EVENT}
                                data-icon=${option.icon ?? nothing}
                            >
                                ${option.label}
                            </option>`,
                    )}
                </ha-ws-select-field>
                <span id="ha-device-event-spinner" ?hidden=${!this._spinning}>
                    ${unsafeSVG(FA_ICONS.refresh)}
                </span>
            </div>
            <ha-ws-device-fields
                id="ha-device-fields"
                @change=${this._onFields}
            ></ha-ws-device-fields>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-device-form': HaDeviceForm;
    }
}

defineElement('ha-ws-device-form', HaDeviceForm);
