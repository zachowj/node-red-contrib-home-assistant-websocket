import {
    type HaDataSource,
    setHaDataSource,
} from '@ha-websocket/editor-components/ha-data-source';
import { EditorNodeInstance, EditorRED } from 'node-red';

import { type ConfigServerEditorNodeProperties } from '../nodes/config-server/editor';
import { changeEvent, changes, getProperties, getStore } from './data';

declare const RED: EditorRED;

// The lib's view of the comms stores (ADR 0001): the editor's only source of
// Home Assistant data for its components.
const source: HaDataSource = {
    get: getStore,

    subscribe(serverId, kind, cb) {
        const type = changeEvent(serverId, kind);
        const listener = () => cb();
        changes.addEventListener(type, listener);
        return () => changes.removeEventListener(type, listener);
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
};

export function registerHaDataSource(): void {
    setHaDataSource(source);
}
