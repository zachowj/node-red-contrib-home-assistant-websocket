import type { ListboxItem } from '@ha-websocket/editor-components/components/NRListbox/NRListbox';

import { adminGet } from './node-red/requests';

/**
 * The search of a host field: asks for the Home Assistant instances on the
 * network once, again only after a failure, and filters them by the query.
 */
export function createHostSearch() {
    let hosts: Promise<ListboxItem[]> | undefined;

    return async (query: string): Promise<ListboxItem[]> => {
        // past the browser's cache
        hosts ??= adminGet<ListboxItem[]>('homeassistant/discover', {
            _: Date.now(),
        }).catch((error: unknown) => {
            hosts = undefined;
            throw error;
        });
        const normalizedQuery = query.toLowerCase();
        return (await hosts).filter(({ label, value }) =>
            `${label} ${value}`.toLowerCase().includes(normalizedQuery),
        );
    };
}
