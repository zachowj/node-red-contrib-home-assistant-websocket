import type { HaTag } from '@ha-websocket/editor-components/ha-data-source';
import { EditorRED } from 'node-red';

import { SERVER_ADD } from '../const';
import { changeEvent, changes } from './data';
import { i18n } from './i18n';
import { adminGet, AdminRequestError } from './node-red/requests';

declare const RED: EditorRED;

const tags = new Map<string, HaTag[]>();
let limitNotification = false;

export const getTags = (serverId: string): HaTag[] | undefined =>
    tags.get(serverId);

const changed = (serverId: string) =>
    changes.dispatchEvent(new Event(changeEvent(serverId, 'tags')));

/**
 * Asks for a server's tags, which aren't kept: what was held is dropped, unless
 * `update` has Home Assistant read them again. A server that isn't ready yet
 * says to deploy.
 */
export async function loadTags(serverId: string, update = false) {
    // a server that is still being added has nothing to ask
    if (serverId === SERVER_ADD) return;
    if (!update) {
        tags.delete(serverId);
        changed(serverId);
    }
    try {
        const list = await adminGet<HaTag[]>(
            `homeassistant/tags/${serverId}`,
            update ? { update } : {},
        );
        tags.set(serverId, list);
        changed(serverId);
    } catch (error) {
        // a list that can't be refreshed stays as it is
        if (
            !update &&
            error instanceof AdminRequestError &&
            error.status === 503 &&
            !limitNotification
        ) {
            limitNotification = true;
            RED.notify(i18n('config-server.error.server_deploy'));
            setTimeout(() => (limitNotification = false), 2000);
        }
    }
}
