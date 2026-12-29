import { EditorRED } from 'node-red';

import { prependAlert } from './alert';
import { changeEvent, changes, getStore } from './data';
import { findField } from './element';
import { i18n } from './i18n';
import { onFieldChange } from './node-red/fields';

declare const RED: EditorRED;

let unsubscribe: (() => void) | undefined;
let stopFields: (() => void)[] = [];

/** The open dialog's server: its server row's, or its entity config's. */
function getServerId(): string | undefined {
    const server = findField('server');
    const entityConfigId = findField('entityConfig')?.value;
    let serverId = server?.value;
    if (!server && entityConfigId) {
        serverId = (
            RED.nodes.node(entityConfigId) as { server?: string } | undefined
        )?.server;
    }

    return serverId === '_ADD_' ? undefined : serverId;
}

/**
 * Greys out, and puts out of reach of mouse and keyboard, every row below the
 * warning. Values stay.
 */
function lockRows(alert: Element, locked: boolean) {
    let row = alert.nextElementSibling;
    for (; row; row = row.nextElementSibling) {
        row.toggleAttribute('inert', locked);
    }
}

/**
 * Warn below the open edit dialog's server row, or the entity config row of a
 * node without one, while the selected server has sent no data, which is why
 * its pickers would have nothing to offer. `lock` also locks the rows below,
 * for a node that builds them from that data. Calling it again for the same
 * dialog replaces the warning.
 */
export function initNoDataAlert({ lock = false } = {}) {
    document.getElementById('noDataAlert')?.remove();
    // Updates go to this element only, never to a later dialog's
    const alert = prependAlert('noDataAlert');
    (findField('server') ?? findField('entityConfig'))
        ?.closest('#dialog-form > *')
        ?.after(alert);
    alert.textContent = i18n(
        lock ? 'home-assistant.ui.no_data_locked' : 'home-assistant.ui.no_data',
    );

    const update = () => {
        unsubscribe?.();
        unsubscribe = undefined;
        const setNoData = (noData: boolean) => {
            alert.hidden = !noData;
            if (lock) lockRows(alert, noData);
        };
        const serverId = getServerId();
        if (!serverId) {
            setNoData(false);
            return;
        }
        const type = changeEvent(serverId, 'entities');
        const toggle = () => setNoData(!getStore(serverId, 'entities'));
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
