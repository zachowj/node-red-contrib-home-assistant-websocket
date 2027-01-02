import '../HaTargetList/HaMatchPreview.js';

import { css, type CSSResultGroup, html, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';

import {
    getHaDataSource,
    type HaDataKind,
    type HaDataSource,
    type HaEntityRegistryEntry,
} from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { deviceAreaLookup, deviceName } from '../../utils/device-area.js';
import { isDynamicValue } from '../../utils/dynamic-value.js';
import { entityIconPath, svgIcon } from '../../utils/entity-icon.js';
import {
    type EntityFacts,
    type EntityFilter,
    entityMatchesFilters,
    filterEntityIds,
} from '../../utils/field-schema.js';
import { t } from '../../utils/translate.js';
import {
    HaRegistrySelector,
    type HaSelectorItem,
} from './HaRegistrySelector.js';

/** The kinds of data `entityItems` reads. */
export const ENTITY_KINDS: readonly HaDataKind[] = [
    'entities',
    'entityRegistry',
    'devices',
    'areas',
    'icons',
];

/**
 * Where an entity is, as `Area › Parent › Device` with the parts it has. Its own
 * area goes before its device's, as in Home Assistant.
 */
function contextLookup(
    source: HaDataSource,
    serverId: string,
): (entry?: HaEntityRegistryEntry) => string | undefined {
    const list = source.get(serverId, 'devices') ?? [];
    const devices = new Map(list.map((device) => [device.id, device]));
    const areaOf = deviceAreaLookup(list);
    const areas = new Map(
        source
            .get(serverId, 'areas')
            ?.map(({ area_id: areaId, name }) => [areaId, name]),
    );
    return (entry) => {
        const device = devices.get(entry?.device_id ?? '');
        const area = areas.get(entry?.area_id || areaOf(device?.id) || '');
        const parent = devices.get(device?.parent_device_id ?? '');
        const parts = [area, deviceName(parent), deviceName(device)];
        return parts.filter(Boolean).join(' › ') || undefined;
    };
}

/**
 * The server's entities as picker items: named by friendly name or id as the
 * server config says, with their area and device, and Home Assistant's icon
 * once the source has sent `icons`. Unsorted; `undefined` until the entities arrive.
 */
export function entityItems(
    source: HaDataSource,
    serverId: string,
): HaSelectorItem[] | undefined {
    const entities = source.get(serverId, 'entities');
    if (!entities) return undefined;
    const byId = source.displayMode(serverId, 'entity') === 'id';
    const icons = source.get(serverId, 'icons');
    const registry = new Map(
        source
            .get(serverId, 'entityRegistry')
            ?.map((entry) => [entry.entity_id, entry]),
    );
    const contextOf = contextLookup(source, serverId);

    return Object.values(entities).map((entity) => {
        const { entity_id: id, attributes } = entity;
        const name = attributes?.friendly_name;
        const entry = registry.get(id);
        const context = contextOf(entry);
        const icon = icons
            ? svgIcon(entityIconPath(entity, icons, entry))
            : undefined;
        return byId
            ? { value: id, label: id, context, description: name, icon }
            : { value: id, label: name || id, context, description: id, icon };
    });
}

/**
 * Entity selector. Offers the entities of the server given as `server-id`,
 * named by their friendly name or their id as the server config says, or a
 * static list given as `items`. Each shows Home Assistant's icon for it, once
 * the source has sent `icons`.
 *
 * With `regex` the value is a pattern for entity ids: a text input, which opens
 * a list of what it matches, takes the picker's place.
 *
 * ## Events
 *
 * - `value-changed` → `{ value: string | string[] }` — fires when the user
 *   selects, removes or clears a value. An array when `multiple`.
 *
 * @example
 * ```html
 * <ha-ws-entity-selector server-id="abc123" label="Entity"></ha-ws-entity-selector>
 * ```
 *
 * @tag ha-ws-entity-selector
 */
export class HaEntitySelector extends HaRegistrySelector {
    static override styles: CSSResultGroup = [
        HaRegistrySelector.styles,
        css`
            /* the id, under the name, as Home Assistant shows it */
            :host(:not([data-names-below])) .detail,
            :host(:not([data-names-below])) ha-ws-listbox .nrwc-description {
                font-family: var(
                    --nrwc-font-family-monospace,
                    var(--red-ui-monospace-font, monospace)
                );
            }
        `,
    ];

    protected override get _emptyRowLabel() {
        return t('common.addKind.entity');
    }

    protected override readonly _kinds = ENTITY_KINDS;

    /**
     * Optional domain filter, e.g. `"light"`, `"switch"`, `"sensor"`.
     * When set, only entities whose `entity_id` starts with `<domain>.` are shown,
     * whichever source the items come from. Multiple domains can be separated by
     * spaces: `"light switch"`.
     */
    @property({ type: String }) domain: string = '';

    /** When not empty, only these entity ids are offered. */
    @property({ attribute: false }) include: string[] = [];

    /** These entity ids are not offered. */
    @property({ attribute: false }) exclude: string[] = [];

    /**
     * Home Assistant's `filter` entries: an entity is offered when it matches
     * every key of any one entry. Entries without these keys leave it be.
     */
    @property({ attribute: false }) filters: EntityFilter[] = [];

    /** When set, only entities with this attribute are offered. */
    @property({ attribute: 'required-attribute' }) requiredAttribute = '';

    /** The value is a regex matched against entity ids, not one of them. */
    @property({ type: Boolean }) regex = false;

    protected override willUpdate(changed: PropertyValues) {
        // the picker goes, so it must not stay open
        if (this.regex) this.close();
        super.willUpdate(changed);
    }

    protected override renderControl() {
        if (!this.regex) return super.renderControl();
        const text = String(this.value ?? '');
        return html`<input
                type="text"
                id="control"
                aria-labelledby="label"
                spellcheck="false"
                .value=${text}
                ?disabled=${this.disabled}
                aria-invalid=${this.invalid}
                aria-required=${this.requiredState}
                aria-describedby=${this.describedBy}
                @input=${this._onPatternInput}
            /><ha-ws-match-preview
                .serverId=${this.serverId}
                .text=${isDynamicValue(text) ? '' : text}
            ></ha-ws-match-preview>`;
    }

    private _onPatternInput(e: Event) {
        this.commit((e.target as HTMLInputElement).value);
    }

    protected override _itemsFrom(
        source: HaDataSource,
        serverId: string,
    ): HaSelectorItem[] | undefined {
        this.toggleAttribute(
            'data-names-below',
            source.displayMode(serverId, 'entity') === 'id',
        );
        return entityItems(source, serverId);
    }

    /** What the source knows of an entity, read when the filters need it. */
    private _factsLookup(): (entityId: string) => EntityFacts {
        const source = this.filters.length ? getHaDataSource() : undefined;
        const states = source?.get(this.serverId, 'entities');
        const platforms = new Map(
            (source?.get(this.serverId, 'entityRegistry') ?? []).map((r) => [
                r.entity_id,
                r.platform,
            ]),
        );
        return (entityId) => ({
            entityId,
            attributes: states?.[entityId]?.attributes,
            platform: platforms.get(entityId),
        });
    }

    protected override _visibleItems(
        items: HaSelectorItem[],
    ): HaSelectorItem[] {
        const domains = this.domain.split(/\s+/).filter(Boolean);
        const allowed = new Set(
            filterEntityIds(
                items.map((item) => item.value),
                { include: this.include, exclude: this.exclude },
            ),
        );
        const facts = this._factsLookup();
        const states = this.requiredAttribute
            ? getHaDataSource()?.get(this.serverId, 'entities')
            : undefined;
        return items.filter(
            (item) =>
                allowed.has(item.value) &&
                (domains.length === 0 ||
                    domains.some((d) => item.value.startsWith(`${d}.`))) &&
                (!this.requiredAttribute ||
                    !!states?.[item.value]?.attribute_names?.includes(
                        this.requiredAttribute,
                    )) &&
                entityMatchesFilters(this.filters, facts(item.value)),
        );
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-entity-selector': HaEntitySelector;
    }
}

defineElement('ha-ws-entity-selector', HaEntitySelector);
