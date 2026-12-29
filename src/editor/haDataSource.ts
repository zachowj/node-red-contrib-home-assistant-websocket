import {
    type HaDataKind,
    type HaDataMap,
    type HaDataSource,
    setHaDataSource,
} from '@ha-websocket/editor-components/ha-data-source';
import { EditorNodeInstance, EditorRED } from 'node-red';

import { type ConfigServerEditorNodeProperties } from '../nodes/config-server/editor';
import {
    changeEvent,
    changes,
    getProperties,
    getStore,
    type StoreKind,
} from './data';
import { getServerChoices, isChoiceKind } from './haChoices';
import { getDeviceCapabilities, getDeviceEvents } from './haDevices';
import { getEntityIcons } from './haIcons';
import {
    getDocumentationUrl,
    getDomainIcons,
    getTranslations,
} from './haResources';
import { getTags, loadTags } from './haTags';

declare const RED: EditorRED;

// The lib's view of the comms stores (ADR 0001): the editor's only source of
// Home Assistant data for its components. Icons, tags and choice lists
// load on demand.
const source: HaDataSource = {
    get<K extends HaDataKind>(serverId: string, kind: K) {
        let data: unknown;
        if (kind === 'icons') data = getEntityIcons(serverId);
        else if (kind === 'tags') data = getTags(serverId);
        else if (isChoiceKind(kind)) data = getServerChoices(serverId, kind);
        else data = getStore(serverId, kind as StoreKind);
        return data as HaDataMap[K] | undefined;
    },

    subscribe(serverId, kind, cb) {
        const type = changeEvent(serverId, kind);
        const listener = () => cb();
        changes.addEventListener(type, listener);
        return () => changes.removeEventListener(type, listener);
    },

    load(serverId, _kind, { update } = {}) {
        loadTags(serverId, update);
    },

    properties(serverId, entityId = '') {
        return getStore(serverId, 'entities')
            ? getProperties(serverId, entityId)
            : undefined;
    },

    displayMode(serverId, selector) {
        const server = RED.nodes.node(serverId) as
            EditorNodeInstance<ConfigServerEditorNodeProperties> | undefined;
        const mode = server?.[`${selector}Selector`];
        return mode === 'id' ? 'id' : 'friendlyName';
    },

    translations: getTranslations,

    documentationUrl: getDocumentationUrl,

    deviceEvents: getDeviceEvents,

    deviceCapabilities: getDeviceCapabilities,

    domainIcons: getDomainIcons,
};

export function registerHaDataSource(): void {
    setHaDataSource(source);
}
