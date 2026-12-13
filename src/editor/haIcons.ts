import type {
    HaIcons,
    HaStateIcons,
} from '@ha-websocket/editor-components/ha-data-source';

import { changeEvent, changes, getStore } from './data';
import { getIcons, getMdiPaths } from './haResources';

// Names per request, to keep the URL short
const MDI_CHUNK = 50;

interface ServerIcons {
    icons: HaIcons;
    /** Whether the domain icons have arrived: there are none to show before. */
    ready: boolean;
    loadingComponents: boolean;
    // asked for already, or being asked for
    platforms: Set<string>;
    names: Set<string>;
}

const servers = new Map<string, ServerIcons>();

/**
 * A server's icons for its entities, as the lib's `icons` kind: `undefined`
 * until its domain icons arrive. The first call starts loading them, and
 * from then on the icons of new platforms and of the `mdi:` names entities set
 * load as entities and the registry change. Fires the `icons` change event
 * when more arrive.
 */
export function getEntityIcons(serverId: string): HaIcons | undefined {
    let server = servers.get(serverId);
    if (!server) {
        server = {
            icons: { components: {}, entities: {}, named: {} },
            ready: false,
            loadingComponents: false,
            platforms: new Set(),
            names: new Set(),
        };
        servers.set(serverId, server);
        const refresh = () => load(serverId, server!);
        changes.addEventListener(changeEvent(serverId, 'entities'), refresh);
        changes.addEventListener(
            changeEvent(serverId, 'entityRegistry'),
            refresh,
        );
        refresh();
    }
    return server.ready ? server.icons : undefined;
}

function changed(serverId: string, server: ServerIcons) {
    if (!server.ready) return;
    // a new object, so that whoever compares sees the change
    server.icons = { ...server.icons };
    changes.dispatchEvent(new Event(changeEvent(serverId, 'icons')));
}

function load(serverId: string, server: ServerIcons) {
    loadComponents(serverId, server);
    loadPlatforms(serverId, server);
    loadNames(serverId, server);
}

function loadComponents(serverId: string, server: ServerIcons) {
    if (server.ready || server.loadingComponents) return;
    server.loadingComponents = true;
    getIcons(serverId, 'entity_component').then((components) => {
        server.loadingComponents = false;
        // nothing came: Home Assistant may not be connected, try on a change
        if (Object.keys(components).length === 0) return;
        server.icons.components = components as HaIcons['components'];
        server.ready = true;
        changed(serverId, server);
    });
}

function loadPlatforms(serverId: string, server: ServerIcons) {
    const platforms = new Set<string>();
    for (const entry of getStore(serverId, 'entityRegistry') ?? []) {
        if (
            entry.platform &&
            entry.translation_key &&
            !server.platforms.has(entry.platform)
        ) {
            platforms.add(entry.platform);
        }
    }
    if (platforms.size === 0) return;
    const wanted = [...platforms];
    wanted.forEach((platform) => server.platforms.add(platform));
    getIcons(serverId, 'entity', wanted).then((icons) => {
        if (Object.keys(icons).length === 0) {
            wanted.forEach((platform) => server.platforms.delete(platform));
            return;
        }
        server.icons.entities = {
            ...server.icons.entities,
            ...(icons as Record<
                string,
                Record<string, Record<string, HaStateIcons>>
            >),
        };
        changed(serverId, server);
    });
}

function loadNames(serverId: string, server: ServerIcons) {
    const names = new Set<string>();
    for (const entity of Object.values(getStore(serverId, 'entities') ?? {})) {
        const icon = entity.attributes?.icon;
        if (icon && !server.names.has(icon)) names.add(icon);
    }
    const wanted = [...names];
    for (let i = 0; i < wanted.length; i += MDI_CHUNK) {
        const chunk = wanted.slice(i, i + MDI_CHUNK);
        chunk.forEach((name) => server.names.add(name));
        getMdiPaths(serverId, chunk).then((paths) => {
            if (Object.keys(paths).length === 0) {
                chunk.forEach((name) => server.names.delete(name));
                return;
            }
            server.icons.named = { ...server.icons.named, ...paths };
            changed(serverId, server);
        });
    }
}
