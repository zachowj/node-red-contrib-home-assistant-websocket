import type { HaDataKind, HaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import {
    HaRegistrySelector,
    type HaSelectorItem,
} from './HaRegistrySelector.js';

/**
 * Action selector. Offers the actions (services) of the server given as
 * `server-id`, named `domain.action` and described by Home Assistant.
 *
 * ## Events
 *
 * - `value-changed` → `{ value: string | string[] }` — fires when the user
 *   selects, removes or clears a value. An array when `multiple`.
 *
 * @tag ha-ws-action-selector
 */
export class HaActionSelector extends HaRegistrySelector {
    protected override readonly _kinds: readonly HaDataKind[] = ['services'];

    protected override _itemsFrom(
        source: HaDataSource,
        serverId: string,
    ): HaSelectorItem[] | undefined {
        const services = source.get(serverId, 'services');
        if (!services) return undefined;

        return Object.entries(services).flatMap(([domain, actions]) =>
            Object.entries(actions).map(([action, definition]) => {
                const id = `${domain}.${action}`;
                const { description } = definition as { description?: string };
                return { value: id, label: id, description };
            }),
        );
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-action-selector': HaActionSelector;
    }
}

defineElement('ha-ws-action-selector', HaActionSelector);
