function isContainer(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function collectPaths(value: unknown, path: string, paths: Set<string>): void {
    if (!isContainer(value)) {
        paths.add(path);
        return;
    }

    const keys = Object.keys(value);
    // Arrays are offered as a whole as well as by index, and empty
    // containers are kept as leaves so the property still shows up.
    if (Array.isArray(value) || keys.length === 0) {
        paths.add(path);
    }

    for (const key of keys) {
        collectPaths(value[key], `${path}.${key}`, paths);
    }
}

/**
 * Returns every dot-separated property path of an object. Arrays are listed
 * both by index (e.g. `attributes.supported_color_modes.0`) and as a whole
 * (e.g. `attributes.supported_color_modes`).
 */
export function getPropertyPaths(obj: object): string[] {
    const paths = new Set<string>();
    for (const [key, value] of Object.entries(obj)) {
        // `attribute_names` is a list of names, not a property of the entity
        if (key === 'attribute_names') {
            if (Array.isArray(value)) {
                value.forEach((name) => paths.add(`attributes.${name}`));
            }
            continue;
        }
        collectPaths(value, key, paths);
    }
    return Array.from(paths);
}

/**
 * Merges the property paths of several objects into one de-duplicated list,
 * top-level properties first, then alphabetically.
 */
export function getSortedPropertyPaths(objects: object[]): string[] {
    const paths = new Set<string>();
    for (const obj of objects) {
        for (const path of getPropertyPaths(obj)) {
            paths.add(path);
        }
    }

    return Array.from(paths).sort((a, b) => {
        if (!a.includes('.') && b.includes('.')) return -1;
        if (a.includes('.') && !b.includes('.')) return 1;
        if (a < b) return -1;
        if (a > b) return 1;

        return 0;
    });
}
