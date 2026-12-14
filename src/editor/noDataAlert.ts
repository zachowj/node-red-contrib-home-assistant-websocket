import { EditorRED } from 'node-red';

import { changeEvent, changes, getStore } from './data';
import { i18n } from './i18n';

declare const RED: EditorRED;

let unsubscribe: (() => void) | undefined;

/** The open dialog's server: its server row's, or its entity config's. */
function getServerId(): string | undefined {
    const entityConfigId = $('#node-input-entityConfig').val() as
        string | undefined;
    const serverId = entityConfigId
        ? (RED.nodes.node(entityConfigId) as { server?: string } | undefined)
              ?.server
        : ($('#node-input-server').val() as string | undefined);

    return serverId === '_ADD_' ? undefined : serverId;
}

/**
 * Warn at the top of the open edit dialog while the selected server has sent no
 * data, which is why its pickers have nothing to offer. Calling it again for
 * the same dialog replaces the warning.
 */
export function initNoDataAlert() {
    $('#noDataAlert').remove();
    // Updates go to this element only, never to a later dialog's
    const $alert = $('<div />', {
        id: 'noDataAlert',
        class: 'ui-state-error ha-alert-box',
    }).text(i18n('home-assistant.ui.no_data'));
    $('#dialog-form').prepend($alert);

    const update = () => {
        unsubscribe?.();
        unsubscribe = undefined;
        const serverId = getServerId();
        if (!serverId) {
            $alert.hide();
            return;
        }
        const type = changeEvent(serverId, 'entities');
        const toggle = () => $alert.toggle(!getStore(serverId, 'entities'));
        changes.addEventListener(type, toggle);
        unsubscribe = () => changes.removeEventListener(type, toggle);
        toggle();
    };

    $('#node-input-server, #node-input-entityConfig')
        .off('change.noData')
        .on('change.noData', update);
    update();
}
