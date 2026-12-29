/** What is known about the Node-RED Companion integration. */

export const COMPANION_REPOSITORY_URL =
    'https://github.com/zachowj/hass-node-red';
export const COMPANION_RELEASES_URL = `${COMPANION_REPOSITORY_URL}/releases`;

/** Whether version `current` is `required` or newer. */
export function compareVersion(required: string, current: string) {
    const padded = (version: string) =>
        version
            .split('.')
            .map((part) => part.padStart(5))
            .join('.');

    return padded(required) <= padded(current);
}
