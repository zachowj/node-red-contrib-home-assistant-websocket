import { property } from 'lit/decorators.js';

import type { HaDataKind, HaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import {
    HaRegistrySelector,
    type HaSelectorItem,
} from './HaRegistrySelector.js';

/**
 * Entity selector. Offers the entities of the server given as `server-id`,
 * named by their friendly name or their id as the server config says, or a
 * static list given as `items`.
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
    protected override readonly _kinds: readonly HaDataKind[] = ['entities'];

    /**
     * Optional domain filter, e.g. `"light"`, `"switch"`, `"sensor"`.
     * When set, only entities whose `entity_id` starts with `<domain>.` are shown,
     * whichever source the items come from. Multiple domains can be separated by
     * spaces: `"light switch"`.
     */
    @property({ type: String }) domain: string = '';

    protected override _itemsFrom(
        source: HaDataSource,
        serverId: string,
    ): HaSelectorItem[] | undefined {
        const entities = source.get(serverId, 'entities');
        if (!entities) return undefined;
        const byId = source.displayMode(serverId, 'entity') === 'id';

        return Object.values(entities)
            .map(({ entity_id: id, attributes }) => {
                const name = attributes?.friendly_name;
                return byId
                    ? { value: id, label: id, description: name }
                    : { value: id, label: name || id, description: id };
            })
            .sort((a, b) => a.label.localeCompare(b.label));
    }

    protected override _visibleItems(
        items: HaSelectorItem[],
    ): HaSelectorItem[] {
        const domains = this.domain.split(/\s+/).filter(Boolean);
        if (domains.length === 0) return items;
        return items.filter((item) =>
            domains.some((d) => item.value.startsWith(`${d}.`)),
        );
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-entity-selector': HaEntitySelector;
    }
}

defineElement('ha-ws-entity-selector', HaEntitySelector);
