import { compareVersions } from 'compare-versions';

import { NO_VERSION } from '../const';

/**
 * Whether the companion's version is at least `min`. A missing version, or
 * one that isn't a valid version (e.g. "dev"), counts as older.
 */
export function companionVersionAtLeast(version: string, min: string): boolean {
    if (!version || version === NO_VERSION) {
        return false;
    }
    try {
        return compareVersions(version, min) >= 0;
    } catch {
        return false;
    }
}
