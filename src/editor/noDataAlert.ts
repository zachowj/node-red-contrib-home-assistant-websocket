import { EditorRED } from 'node-red';

import { prependAlert } from './alert';
import { changeEvent, changes, getStore } from './data';
import { i18n } from './i18n';
import { onFieldChange } from './node-red/fields';

declare const RED: EditorRED;

let unsubscribe: (() => void) | undefined;
let stopFields: (() => void)[] = [];

const fieldValue = (selector: string) =>
    document.querySelector<HTMLInputElement>(selector)?.value;

/** The open dialog's server: its server row's, or its entity config's. */
function getServerId(): string | undefined {
    const entityConfigId = fieldValue('#node-input-entityConfig');
    const serverId = entityConfigId
        ? (RED.nodes.node(entityConfigId) as { server?: string } | undefined)
              ?.server
        : fieldValue('#node-input-server');

    return serverId === '_ADD_' ? undefined : serverId;
}

/**
 * Warn at the top of the open edit dialog while the selected server has sent no
 * data, which is why its pickers have nothing to offer. Calling it again for
 * the same dialog replaces the warning.
 */
export function initNoDataAlert() {
    document.getElementById('noDataAlert')?.remove();
    // Updates go to this element only, never to a later dialog's
    const alert = prependAlert('noDataAlert');
    alert.textContent = i18n('home-assistant.ui.no_data');

    const update = () => {
        unsubscribe?.();
        unsubscribe = undefined;
        const serverId = getServerId();
        if (!serverId) {
            alert.hidden = true;
            return;
        }
        const type = changeEvent(serverId, 'entities');
        const toggle = () => {
            alert.hidden = !!getStore(serverId, 'entities');
        };
        changes.addEventListener(type, toggle);
        unsubscribe = () => changes.removeEventListener(type, toggle);
        toggle();
    };

    stopFields.forEach((stop) => stop());
    stopFields = ['#node-input-server', '#node-input-entityConfig'].map(
        (field) => onFieldChange(field, update),
    );
    update();
}
