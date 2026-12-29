import { EditorNodeInstance, EditorRED } from 'node-red';

import { NodeType } from '../const';
import { initNoDataAlert } from './noDataAlert';
import { onFieldChange } from './node-red/fields';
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

export function getSelectedServerId() {
    return serverId;
}
