import '@ha-websocket/editor-components/components/HaAlert/HaAlert';

import { EditorNodeInstance } from 'node-red';

import { i18n } from './i18n';
import { openInNewTab } from './links';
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

const setup = (node: EditorNodeInstance<HassNodeProperties>) => {
    document
        .querySelectorAll('#dialog-form, #node-config-dialog-edit-form')
        .forEach((form) => form.classList.add('home-assistant'));
    versionCheckOnEditPrepare(node);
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
