import {
    HA_CHOICE_KINDS,
    type HaChoiceKind,
} from '@ha-websocket/editor-components/ha-data-source';

import { HassChoice } from '../types/home-assistant';
import { changeEvent, changes } from './data';
import { getChoices } from './haResources';

interface List {
    choices?: HassChoice[];
    loading: boolean;
    /** The services arrived during a request, which may have been too early. */
    again?: boolean;
}

const lists = new Map<string, List>();

export const isChoiceKind = (kind: string): kind is HaChoiceKind =>
    (HA_CHOICE_KINDS as readonly string[]).includes(kind);

/**
 * One of a server's choice lists: `undefined` until it arrives. The first call
 * starts loading it. Home Assistant may not be connected then, so a list that
 * didn't come is asked for again when the server sends its services, which it
 * does on connecting. Fires the kind's change event when the list arrives.
 */
export function getServerChoices(
    serverId: string,
    kind: HaChoiceKind,
): HassChoice[] | undefined {
    const key = changeEvent(serverId, kind);
    let list = lists.get(key);
    if (!list) {
        list = { loading: false };
        lists.set(key, list);
        const refresh = () => load(serverId, kind, list!);
        changes.addEventListener(changeEvent(serverId, 'services'), refresh);
        refresh();
    }
    return list.choices;
}

async function load(serverId: string, kind: HaChoiceKind, list: List) {
    if (list.choices) return;
    if (list.loading) {
        list.again = true;
        return;
    }
    list.loading = true;
    list.again = false;
    list.choices = await getChoices(serverId, kind);
    list.loading = false;
    if (list.choices) {
        changes.dispatchEvent(new Event(changeEvent(serverId, kind)));
    } else if (list.again) {
        load(serverId, kind, list);
    }
}
