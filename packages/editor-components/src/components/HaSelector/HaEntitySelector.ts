import { html } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import {
    HaRegistrySelector,
    type HaSelectorItem,
} from './HaRegistrySelector.js';

/**
 * Raw shape returned by the Home Assistant `/api/states` REST endpoint,
 * or stored in a global variable populated by a websocket subscription.
 */
export interface HaEntityState {
    entity_id: string;
    state: string;
    attributes?: {
        friendly_name?: string;
        icon?: string;
        [key: string]: unknown;
    };
    last_changed?: string;
    last_updated?: string;
}

/**
 * Entity state selector using the Home Assistant registry.
 *
 * ## Data sources (evaluated in priority order)
 *
 * 1. `.items` — inject a pre-built `HaSelectorItem[]` directly.
 * 2. `.globalVar` — name of a `window.*` property populated by a websocket,
 *    e.g. `"__haEntities"`. Dot-notation is supported.
 * 3. `.apiUrl` — HTTP endpoint, defaults to `/api/states` (HA REST API).
 *    Requires a valid HA long-lived access token in the browser session.
 *
 * ## Live updates
 *
 * Dispatch a `ha-registry-updated` custom event on `document` with
 * `detail: { type: 'entity', data: HaEntityState[] }` to push new data
 * without polling.
 *
 * ## Events
 *
 * - `value-changed` → `{ value: string }` — fires when the user selects or
 *   clears a value.
 *
 * @example
 * ```html
 * <!-- HTTP -->
 * <ha-ws-entity-selector api-url="/api/states" label="Entity"></ha-ws-entity-selector>
 *
 * <!-- Global var (websocket-populated) -->
 * <ha-ws-entity-selector global-var="__haEntities" label="Entity"></ha-ws-entity-selector>
 *
 * <!-- Direct injection -->
 * <ha-ws-entity-selector id="sel"></ha-ws-entity-selector>
 * <script>
 *   document.getElementById('sel').items = [
 *     { value: 'light.living_room', label: 'Living Room (light.living_room)' }
 *   ];
 * </script>
 * ```
 *
 * @tag ha-ws-entity-selector
 */
export class HaEntitySelector extends HaRegistrySelector {
    /** Registry type identifier — used to filter `ha-registry-updated` events. */
    override registryType: string = 'entity';

    /**
     * Optional domain filter, e.g. `"light"`, `"switch"`, `"sensor"`.
     * When set, only entities whose `entity_id` starts with `<domain>.` are shown,
     * whichever source the items come from. Multiple domains can be separated by
     * spaces: `"light switch"`.
     */
    @property({ type: String }) domain: string = '';

    static override styles = HaRegistrySelector.styles;

    protected override _transformItems(rawData: unknown[]): HaSelectorItem[] {
        const states = rawData as HaEntityState[];

        return [...states]
            .sort((a, b) => {
                const la = this._entityLabel(a).toLowerCase();
                const lb = this._entityLabel(b).toLowerCase();
                return la < lb ? -1 : la > lb ? 1 : 0;
            })
            .map((s) => ({
                label: this._entityLabel(s),
                value: s.entity_id,
                description: s.entity_id,
            }));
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

    private _entityLabel(s: HaEntityState): string {
        return s.attributes?.friendly_name ?? s.entity_id;
    }

    override render() {
        // Delegate to base — entity selector has no extra UI, just inherits.
        return html`${super.render()}`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-entity-selector': HaEntitySelector;
    }
}

defineElement('ha-ws-entity-selector', HaEntitySelector);
