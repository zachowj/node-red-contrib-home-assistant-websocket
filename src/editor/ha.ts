import '@ha-websocket/editor-components/components/HaAlert/HaAlert';

import { EditorNodeInstance } from 'node-red';

import { element, findField } from './element';
import * as haServer from './haserver';
import { i18n } from './i18n';
import { openInNewTab } from './links';
import { bindShowWhen } from './node-red/fields';
import { HassNodeProperties } from './types';
import { isCurrentVersion, versionCheckOnEditPrepare } from './version';

export enum NodeCategory {
    Config = 'config',
    HomeAssistant = 'home_assistant',
    HomeAssistantDeprecated = 'home_assistant_deprecated',
    HomeAssistantEntities = 'home_assistant_entities',
}

export enum NodeColor {
    Action = '#46B1EF',
    Alpha = '#E78BB9',
    Api = '#7CDFFD',
    Beta = '#77DD77',
    Data = '#5BCBF7',
    Deprecated = '#A6BBCF',
    Event = '#399CDF',
    HaBlue = '#41BDF5',
}

/** Sets `serverId` on each element of the tray that has one. */
function setTrayServerId(serverId: string) {
    element('dialog-form')
        .querySelectorAll<HTMLElement & { serverId?: string }>('*')
        .forEach((control) => {
            if ('serverId' in control) control.serverId = serverId;
        });
}

const isConfigNode = (node: EditorNodeInstance<HassNodeProperties>) =>
    (node as unknown as { _def: { category: string } })._def.category ===
    NodeCategory.Config;

/** The `data-show-when` rows of the dialog that is being opened. */
function setupShowWhen(node: EditorNodeInstance<HassNodeProperties>) {
    // Dialogs stack, and repeat their ids: the newest is the last
    const forms = document.querySelectorAll(
        isConfigNode(node) ? '#node-config-dialog-edit-form' : '#dialog-form',
    );
    const form = forms[forms.length - 1];
    if (form) bindShowWhen(form);
}

/**
 * The server wiring of a node's tray with a server row: the default server,
 * the no-data alert, and the selected server on every control that shows its
 * data.
 */
function setupServer(node: EditorNodeInstance<HassNodeProperties>) {
    // A config node's dialog can sit on top of a node's tray, whose server row
    // is not its own
    if (isConfigNode(node) || !findField('server')) return;

    haServer.init(node, '#node-input-server', setTrayServerId);
    setTrayServerId(haServer.getSelectedServerId());
}

const setup = (node: EditorNodeInstance<HassNodeProperties>) => {
    document
        .querySelectorAll('#dialog-form, #node-config-dialog-edit-form')
        .forEach((form) => form.classList.add('home-assistant'));
    versionCheckOnEditPrepare(node);
    setupServer(node);
    // after the server, so that a rule on its field reads the default one
    setupShowWhen(node);
};

const repositoryUrl =
    'https://github.com/zachowj/node-red-contrib-home-assistant-websocket';

const betaWarning = (id: number) => {
    const alert = document.createElement('ha-ws-alert');
    alert.type = 'warning';
    alert.innerHTML = i18n('home-assistant.ui.beta_warning', {
        issuesUrl: `${repositoryUrl}/issues`,
        discussionUrl: `${repositoryUrl}/discussions/${id}`,
    });
    alert.querySelectorAll('a').forEach(openInNewTab);

    return alert;
};

function labelStyle(this: EditorNodeInstance<HassNodeProperties>) {
    const classes: string[] = [];

    if (!isCurrentVersion(this)) {
        classes.push('ha-node-label-legacy');
    }
    if (this.name) classes.push('node_label_italic');

    return classes.join(' ');
}

export default {
    betaWarning,
    labelStyle,
    setup,
};
