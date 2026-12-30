import { compareVersions } from 'compare-versions';

import { COMPANION_MIN_VERSION, NO_VERSION } from '../const';

/**
 * Whether the companion is older than the nodes work with. A missing version,
 * or one that can't be compared (e.g. "dev"), isn't.
 */
export function isCompanionTooOld(version: string): boolean {
    if (!version || version === NO_VERSION) {
        return false;
    }
    try {
        return compareVersions(version, COMPANION_MIN_VERSION) < 0;
    } catch {
        return false;
    }
}
