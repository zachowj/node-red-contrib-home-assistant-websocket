import '@ha-websocket/editor-components/components/HaExposeAs/HaExposeAs';
import '@ha-websocket/editor-components/components/HaHelpBar/HaHelpBar';
import '@ha-websocket/editor-components/components/HaIntegrationAlert/HaIntegrationAlert';

import type { NROutputProperties } from '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';
import { EditorNodeInstance, EditorRED } from 'node-red';

import {
    COMPANION_MIN_VERSION,
    EntityType,
    NodeType,
    SERVER_ADD,
} from '../const';
import { element, findField } from './element';
import { saveEntityType } from './entityType';
import * as haServer from './haserver';
import { integrationNodes } from './integration';
import { initNoDataAlert } from './noDataAlert';
import {
    bindRequireOne,
    bindShowWhen,
    onFieldChange,
    saveNothingWithoutValue,
} from './node-red/fields';
import { setOutputTypes } from './output-properties-row';
import type { OutputTypeName } from './output-value-types';
import { HassNodeProperties, OutputProperty } from './types';
import { isCurrentVersion, versionCheckOnEditPrepare } from './version';

declare const RED: EditorRED;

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
    Data = '#5BCBF7',
    Deprecated = '#A6BBCF',
    Event = '#399CDF',
    HaBlue = '#41BDF5',
}

/** Sets `serverId` on each element of the form that has one. */
function setServerId(form: Element, serverId: string) {
    form.querySelectorAll<HTMLElement & { serverId?: string }>('*').forEach(
        (control) => {
            if ('serverId' in control) control.serverId = serverId;
        },
    );
}

const setTrayServerId = (serverId: string) =>
    setServerId(element('dialog-form'), serverId);

const isConfigNode = (node: EditorNodeInstance<HassNodeProperties>) =>
    (node as unknown as { _def: { category: string } })._def.category ===
    NodeCategory.Config;

/** The form of the dialog that is being opened. */
function openForm(node: EditorNodeInstance<HassNodeProperties>) {
    // Dialogs stack, and repeat their ids: the newest is the last
    const forms = document.querySelectorAll<HTMLElement>(
        isConfigNode(node) ? '#node-config-dialog-edit-form' : '#dialog-form',
    );
    return forms[forms.length - 1];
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

/**
 * A config node's dialog: the node's id, for `findConfigField`, and the server
 * of its server row, if it has one, on every control that shows its data. Not
 * through `haServer`, whose state is the tray's underneath.
 */
function setupConfigDialog(
    node: EditorNodeInstance<HassNodeProperties>,
    form: HTMLElement,
) {
    form.dataset.nodeId = node.id;
    const server = form.querySelector<HTMLSelectElement>(
        '#node-config-input-server',
    );
    if (!server) return;
    onFieldChange(server, ({ value }) => setServerId(form, value), {
        immediate: true,
    });
}

/**
 * The server of an entity node's tray: its entity config's, for the integration
 * alert and every control that shows its data.
 */
function followEntityConfig(form: Element) {
    const alert = form.querySelector('ha-ws-integration-alert');
    onFieldChange<HTMLSelectElement>(
        '#node-input-entityConfig',
        ({ value }) => {
            const id = value === SERVER_ADD ? '' : value;
            const config = id
                ? (RED.nodes.node(id) as { server?: string } | undefined)
                : undefined;
            setTrayServerId(config?.server ?? '');
            if (alert) alert.entityConfigSelected = !!id;
        },
        { immediate: true },
    );
    initNoDataAlert();
}

/**
 * What a node's tray has to do with the Node-RED Companion integration: the
 * integration alert, the "Expose as" row, and the type of an entity config
 * added from the tray.
 */
function setupIntegration(
    node: EditorNodeInstance<HassNodeProperties>,
    form: Element,
) {
    const needs = integrationNodes[node.type as unknown as NodeType];
    const alert = form.querySelector('ha-ws-integration-alert');
    if (alert) alert.minVersion = needs ? COMPANION_MIN_VERSION : undefined;
    const exposeAs = form.querySelector('ha-ws-expose-as');
    if (exposeAs) exposeAs.requiresIntegration = !needs;

    if (needs?.entityType) {
        saveEntityType(needs.entityType);
        followEntityConfig(form);
    }
    saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');
}

/**
 * The output properties row, if the tray has one. Node-RED has filled it like
 * any field, through jQuery, which turns each row into a string: the rows are
 * set again.
 */
function setupOutputProperties(
    node: EditorNodeInstance<HassNodeProperties>,
    form: Element,
    outputTypes?: OutputTypeName[],
) {
    const outputs = form.querySelector<NROutputProperties>(
        '#node-input-outputProperties',
    );
    if (!outputs) return;

    saveNothingWithoutValue('ha-ws-output-properties');
    setOutputTypes(outputs.id, outputTypes);
    outputs.value = (node as { outputProperties?: OutputProperty[] })
        .outputProperties as NROutputProperties['value'];
}

interface SetupOptions {
    /** The node's own output value types (see `outputValueTypes`). */
    outputTypes?: OutputTypeName[];
}

const setup = (
    node: EditorNodeInstance<HassNodeProperties>,
    { outputTypes }: SetupOptions = {},
) => {
    document
        .querySelectorAll('#dialog-form, #node-config-dialog-edit-form')
        .forEach((form) => form.classList.add('home-assistant'));
    versionCheckOnEditPrepare(node);
    setupServer(node);
    const form = openForm(node);
    if (!form) return;
    // a config node's dialog has none of these, and can sit on top of a tray
    if (isConfigNode(node)) {
        setupConfigDialog(node, form);
    } else {
        setupIntegration(node, form);
        setupOutputProperties(node, form, outputTypes);
    }
    // after the server, so that a rule on its field reads the default one
    bindShowWhen(form);
    bindRequireOne(form);
    form.addEventListener('ha-ws-notify', ({ detail }) => {
        // RED.notify shows more than the strings its types name
        RED.notify(detail.message as string, detail.type);
    });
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
    labelStyle,
    setup,
};
