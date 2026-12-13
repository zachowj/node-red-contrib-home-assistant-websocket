import type {
    HaEntity,
    HaEntityRegistryEntry,
    HaIcons,
    HaStateIcons,
} from '../data/ha-data-source.js';

/** Home Assistant's icon for an entity nothing else gives one: mdi:bookmark. */
export const FALLBACK_ENTITY_ICON =
    'M17,3H7A2,2 0 0,0 5,5V21L12,18L19,21V5C19,3.89 18.1,3 17,3Z';

function byState(icons: HaStateIcons | undefined, state: string) {
    return icons?.state?.[state] ?? icons?.default;
}

/**
 * The SVG path of an entity's icon, chosen as Home Assistant's frontend does:
 * the icon the entity sets, then its translation key's, then its device
 * class's, then its domain's, each by state before its default. Numeric ranges
 * aren't looked at.
 */
export function entityIconPath(
    entity: HaEntity,
    icons: HaIcons,
    registryEntry?: HaEntityRegistryEntry,
): string {
    const named = entity.attributes?.icon;
    if (named && icons.named[named]) return icons.named[named];

    const domain = entity.entity_id.split('.', 1)[0];
    const { state } = entity;
    const { platform, translation_key: key } = registryEntry ?? {};
    if (platform && key) {
        const path = byState(icons.entities[platform]?.[domain]?.[key], state);
        if (path) return path;
    }

    const component = icons.components[domain];
    const deviceClass = entity.attributes?.device_class;
    return (
        (deviceClass && byState(component?.[deviceClass], state)) ||
        byState(component?._, state) ||
        FALLBACK_ENTITY_ICON
    );
}

/** An SVG path as an icon string for a list row. */
export function svgIcon(path: string): string {
    // paths come from @mdi/js; anything else would not be a path
    const d = path.replace(/[^\d\sA-Za-z.,-]/g, '');
    return `<svg class="ha-icon" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
}
