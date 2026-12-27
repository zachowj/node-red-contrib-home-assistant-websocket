import '@ha-websocket/editor-components/components/HaAlert/HaAlert';

import { EditorNodeInstance } from 'node-red';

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
    alert.innerHTML = `
        Beta version: Config should be stable and hopefully not too many bugs.
        <br />
        Found an issue? Post it in
        <a href="${repositoryUrl}/issues" target="_blank" rel="noreferrer">
            issues
        </a>
        . Have questions or comments? Post them
        <a href="${repositoryUrl}/discussions/${id}" target="_blank" rel="noreferrer">
            here
        </a>
        .
    `;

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
