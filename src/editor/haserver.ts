import { HassServices } from 'home-assistant-js-websocket';
import { EditorNodeInstance, EditorRED } from 'node-red';

import { NodeType } from '../const';
import {
    HassArea,
    HassAreas,
    HassFloor,
    HassLabel,
    SlimHassDevice,
    SlimHassEntity,
} from '../types/home-assistant';
import * as haData from './data';
import { initNoDataAlert } from './noDataAlert';
import { onFieldChange } from './node-red/fields';
import { adminGet } from './node-red/requests';
import { HassNodeProperties } from './types';

declare const RED: EditorRED;

// Editing one of these without the server's data could lose stored values
const BUILT_FROM_SERVER_DATA: string[] = [NodeType.Action, NodeType.Device];

let serverField: HTMLSelectElement | null;
let serverId: string;

function setDefault() {
    let defaultServer: string | undefined;
    RED.nodes.eachConfig((n: any) => {
        if (n.type === NodeType.Server && !defaultServer) defaultServer = n.id;

        return true;
    });
    if (defaultServer && serverField) serverField.value = defaultServer;
}

export function init(
    n: EditorNodeInstance<HassNodeProperties>,
    server: string,
    onChange?: (serverId: string) => void,
) {
    serverField = document.querySelector<HTMLSelectElement>(server);

    if (!n.server) {
        setDefault();
    }
    serverId = selectedValue();
    // While the editor fills the row it reports the server it already has
    let opening = true;
    setTimeout(() => (opening = false), 500);
    onServerChange(() => {
        const selected = selectedValue();
        if (opening && selected === serverId) return;
        serverId = selected;
        onChange?.(serverId);
    });
    initNoDataAlert({ lock: BUILT_FROM_SERVER_DATA.includes(n.type) });
}
/** The value of the server row */
function selectedValue() {
    return serverField?.value as string;
}

function onServerChange(handler: () => void) {
    if (serverField) onFieldChange(serverField, handler);
}

/**
 * Runs `handler` whenever another server is selected, for what `ha.setup` can't
 * do by setting `serverId` on a control. Call it after `ha.setup`.
 */
export function followServer(handler: (serverId: string) => void) {
    let followed = serverId;
    onServerChange(() => {
        const selected = selectedValue();
        if (selected === followed) return;
        followed = selected;
        handler(selected);
    });
}

export function getSelectedServerId() {
    return serverId;
}

export function fetch<T>(type: string, params: Record<string, unknown> = {}) {
    return adminGet<T>(`homeassistant/${type}/${selectedValue()}`, params);
}

export const getAreaById = (areaId: string): HassArea | undefined => {
    const areas = haData.getAreas(serverId);
    if (areas?.length) {
        return areas.find((a) => a.area_id === areaId);
    }
};

export const getAreas = (): HassAreas => {
    return haData.getAreas(serverId);
};

export const getDevices = (): SlimHassDevice[] => {
    return haData.getDevices(serverId);
};

export const getEntity = (entityId: string): SlimHassEntity => {
    return haData.getEntity(serverId, entityId);
};

export const getEntityRegistry = () => {
    return haData.getEntityRegistry(serverId);
};

export const getEntities = (): SlimHassEntity[] => {
    return Object.values(haData.getEntities(serverId));
};

export const getFloors = (): HassFloor[] => {
    return haData.getFloors(serverId);
};

export const getLabels = (): HassLabel[] => {
    return haData.getLabels(serverId);
};

/** The data the targets are expanded and filtered from. */
export const getRegistries = () => ({
    entities: getEntities(),
    entityRegistry: getEntityRegistry(),
    devices: getDevices(),
    areas: getAreas(),
    floors: getFloors(),
    labels: getLabels(),
});

export const getServices = (): HassServices => {
    return haData.getServices(serverId);
};
