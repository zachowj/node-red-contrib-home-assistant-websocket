import { EditorRED } from 'node-red';

import { NO_VERSION, NodeType, ValueIntegrationMode } from '../const';
import { SentenceMode } from '../nodes/sentence/const';
import { prependAlert } from './alert';
import { changeEvent, changes, getStore } from './data';
import { i18n } from './i18n';
import { initNoDataAlert } from './noDataAlert';
import { onFieldChange, showRowsWhen } from './node-red/fields';
import { HassNodeProperties } from './types';
import * as haUtils from './utils';

declare const RED: EditorRED;

let node: HassNodeProperties;
const NodeMinIntegraionVersion = {
    [NodeType.BinarySensor]: '1.1.0',
    [NodeType.Button]: '1.0.4',
    [NodeType.Device]: '4.0.2',
    [NodeType.Number]: '1.3.0',
    [NodeType.Select]: '1.4.0',
    [NodeType.Sentence]: '4.1.0',
    [NodeType.Sensor]: '1.1.0',
    [NodeType.Switch]: '1.1.0',
    [NodeType.Tag]: '0.5.0',
    [NodeType.Text]: '1.3.0',
    [NodeType.TimeEntity]: '2.1.0',
    [NodeType.Webhook]: '1.6.0',
} as const;
type IntegrationNodeType = keyof typeof NodeMinIntegraionVersion;
// First companion release that reads object_id (the Entity ID field of an
// entity config) from the discovery config
export const ENTITY_ID_MIN_INTEGRATION_VERSION = '5.2.0';

// Fires when a companion version arrives
const versionChanges = new EventTarget();
const INTEGRATION_VERSION_EVENT = 'haIntegrationVersion';
const versionListeners = new Map<string, EventListener>();

const version: { [serverId: string]: string } = {};
// Node type whose integration alert is shown in the open edit dialog
let alertNodeType: IntegrationNodeType | undefined;
// Stops waiting for the server's first data
let unwatchData: (() => void) | undefined;

export function updateIntegration(topic: string, msg: any) {
    const parts = topic.split('/');
    const serverId = parts[2];
    version[serverId] = msg.version;
    versionChanges.dispatchEvent(
        new CustomEvent(INTEGRATION_VERSION_EVENT, { detail: serverId }),
    );

    if (
        alertNodeType &&
        document.getElementById('integrationAlert') &&
        getServerId() === serverId
    ) {
        renderAlert(alertNodeType);
    }
}

function isEntityNode() {
    const nodes = [
        NodeType.BinarySensor,
        NodeType.Button,
        NodeType.Number,
        NodeType.Select,
        NodeType.Sensor,
        NodeType.Switch,
        NodeType.Text,
        NodeType.TimeEntity,
    ];
    return (
        'type' in node && node?.type && nodes.includes(node.type as NodeType)
    );
}

const findField = (id: string) =>
    document.querySelector<HTMLInputElement>(`#node-input-${id}`);

function showExposedAsRow(visible: boolean) {
    const row = document.getElementById('exposed-as-row');
    if (row) row.style.display = visible ? '' : 'none';
}

function getEntityConfigId(editorNode?: {
    entityConfig?: string;
    server?: string;
}): string | undefined {
    // Prefer live edit-dialog fields when present
    const field = findField('entityConfig');
    const entityConfigFromDialog = field?.value;

    if (entityConfigFromDialog && entityConfigFromDialog !== '_ADD_') {
        return entityConfigFromDialog;
    }
    if (editorNode?.entityConfig) {
        return editorNode.entityConfig;
    }
    // In an open dialog, an empty or "Add new" field means nothing is
    // selected; don't fall back to the saved entity config
    if (field && !editorNode) {
        return;
    }
    if (!editorNode?.server && node && isEntityNode()) {
        return (
            (node as HassNodeProperties & { entityConfig?: string })
                .entityConfig || undefined
        );
    }
}

function getServerId(editorNode?: {
    entityConfig?: string;
    server?: string;
}): string | undefined {
    let selectedServer = findField('server')?.value;
    const entityConfigId = getEntityConfigId(editorNode);

    if (entityConfigId) {
        const entity = RED.nodes.node(entityConfigId) as
            Record<string, any> | undefined;
        selectedServer = entity?.server;
    } else if (editorNode?.server) {
        selectedServer = editorNode.server;
    }

    if (!selectedServer || selectedServer === '_ADD_') {
        return;
    }

    return selectedServer;
}

/**
 * Run `handler` with the server id whenever a companion version arrives.
 * Registering again under the same `name` replaces the earlier handler.
 */
export function onIntegrationVersion(
    name: string,
    handler: (serverId: string) => void,
) {
    const previous = versionListeners.get(name);
    if (previous) {
        versionChanges.removeEventListener(INTEGRATION_VERSION_EVENT, previous);
    }
    const listener = (event: Event) =>
        handler((event as CustomEvent<string>).detail);
    versionListeners.set(name, listener);
    versionChanges.addEventListener(INTEGRATION_VERSION_EVENT, listener);
}

function getServerIntegrationVersion(serverId?: string): string {
    return (serverId && version[serverId]) || NO_VERSION;
}

function getIntegrationVersion(editorNode?: {
    entityConfig?: string;
    server?: string;
}): string {
    return getServerIntegrationVersion(getServerId(editorNode));
}

export function isIntegrationLoaded(editorNode?: {
    entityConfig?: string;
    server?: string;
}) {
    return getIntegrationVersion(editorNode) !== NO_VERSION;
}

/**
 * Whether the companion on the given server is known to be older than
 * `minVersion`. An unknown version or a server without the companion is not
 * older, so callers show no hint.
 */
export function isIntegrationOlderThan(
    minVersion: string,
    serverId?: string,
): boolean {
    const current = getServerIntegrationVersion(serverId);
    if (current === NO_VERSION) {
        return false;
    }
    return !haUtils.compareVersion(minVersion, current);
}

/**
 * Whether the current Available typed-input is allowed for the connected
 * companion. Default bool/true is always ok; custom settings need `minVersion`.
 * Used as a node `defaults` validate so the node is marked invalid (orange
 * triangle) and deploy warns.
 */
export function validateAvailableCompanion(
    minVersion: string,
    available?: string,
    availableType?: string,
    editorNode?: HassNodeProperties & {
        entityConfig?: string;
        available?: string;
        availableType?: string;
        mode?: string;
    },
): boolean {
    const availableField = findField('available');
    if (availableField) {
        available = availableField.value ?? '';
        availableType = findField('availableType')?.value ?? availableType;
    } else if (editorNode) {
        available = available ?? editorNode.available;
        availableType = availableType ?? editorNode.availableType;
    }

    // Only set mode uses, and shows, Available
    const mode = availableField ? findField('mode')?.value : editorNode?.mode;
    if (mode && mode !== ValueIntegrationMode.Set) {
        return true;
    }

    const value = available ?? 'true';
    const type = availableType ?? 'bool';
    if (type === 'bool' && value === 'true') {
        return true;
    }
    // Unknown companion version: allow save; runtime still gates custom use
    if (!isIntegrationLoaded(editorNode)) {
        return true;
    }
    return haUtils.compareVersion(
        minVersion,
        getIntegrationVersion(editorNode),
    );
}

/**
 * Warn when Available is not the default bool/true and companion is too old
 * for optional available / availability-only entity updates.
 */
export function setupAvailableCompanionWarning(minVersion: string) {
    const update = () => {
        const companionOk = validateAvailableCompanion(minVersion);

        let alert = document.getElementById('availableCompanionAlert');
        if (!alert) {
            alert = prependAlert('availableCompanionAlert');
            alert.innerHTML = `
                Available settings other than <code>bool</code>/<code>true</code> require the
                <a href="https://github.com/zachowj/hass-node-red" target="_blank" rel="noopener noreferrer">
                Node-RED custom integration version ${minVersion}+
                <i class="fa fa-external-link external-link"></i></a>.`;
        }

        alert.hidden = !isIntegrationLoaded() || companionOk;
    };

    for (const id of ['available', 'availableType', 'mode']) {
        onFieldChange(`#node-input-${id}`, update);
    }
    update();
}

export function init(n: HassNodeProperties) {
    node = n;
    alertNodeType = undefined;
    const type = 'type' in node && (node.type as unknown as NodeType);
    render();
    // Entity nodes have no server row, so `haServer.init` isn't called for them
    if (isEntityNode()) initNoDataAlert();

    const onSourceChange = () => {
        switch (type) {
            case NodeType.BinarySensor:
            case NodeType.Button:
            case NodeType.Number:
            case NodeType.Select:
            case NodeType.Sensor:
            case NodeType.Switch:
            case NodeType.Text:
            case NodeType.TimeEntity:
            case NodeType.Device:
            case NodeType.Webhook:
                renderAlert(type);
                break;
            case NodeType.Sentence:
                showExposedAsRow(
                    findField('mode')?.value === SentenceMode.Trigger,
                );
                renderAlert(type);
                break;
            case NodeType.EventsAll:
            case NodeType.EventsCalendar:
            case NodeType.EventsState:
            case NodeType.PollState:
            case NodeType.Tag:
            case NodeType.TriggerState:
            case NodeType.Zone:
            case NodeType.Time:
            default:
                toggleExposeAs();
                break;
        }
    };
    onFieldChange('#node-input-server', onSourceChange);
    onFieldChange('#node-input-entityConfig', onSourceChange);

    if (isEntityNode()) {
        showRowsWhen(
            '#exposed-as-row',
            '#node-input-mode',
            (mode) => mode === ValueIntegrationMode.Listen,
        );
    }
}

function render() {
    const type = 'type' in node && (node.type as unknown as NodeType);

    switch (type) {
        case NodeType.BinarySensor:
        case NodeType.Button:
        case NodeType.Number:
        case NodeType.Select:
        case NodeType.Sensor:
        case NodeType.Switch:
        case NodeType.Text:
        case NodeType.TimeEntity:
        case NodeType.Device:
        case NodeType.Sentence:
        case NodeType.Webhook:
            renderAlert(type);
            break;
        case NodeType.EventsAll:
        case NodeType.EventsCalendar:
        case NodeType.EventsState:
        case NodeType.PollState:
        case NodeType.Tag:
        case NodeType.Time:
        case NodeType.TriggerState:
        case NodeType.Zone:
            break;
    }
}

export enum IntegrationAlertState {
    NoEntityConfig = 'no_entity_config',
    EntityConfigNoServer = 'entity_config_no_server',
    NoServer = 'no_server',
    NotLoaded = 'not_loaded',
    Outdated = 'outdated',
    Ok = 'ok',
}

export function getIntegrationAlertState({
    serverId,
    currentVersion,
    minVersion,
    entityConfig,
}: {
    serverId?: string;
    currentVersion: string;
    minVersion: string;
    // Set for nodes that get their server from an entity config
    entityConfig?: { selected: boolean };
}): IntegrationAlertState {
    if (entityConfig && !entityConfig.selected) {
        return IntegrationAlertState.NoEntityConfig;
    }
    if (!serverId) {
        return entityConfig
            ? IntegrationAlertState.EntityConfigNoServer
            : IntegrationAlertState.NoServer;
    }
    if (currentVersion === NO_VERSION) {
        return IntegrationAlertState.NotLoaded;
    }
    if (!haUtils.compareVersion(minVersion, currentVersion)) {
        return IntegrationAlertState.Outdated;
    }

    return IntegrationAlertState.Ok;
}

const DOCS_URL =
    'https://zachowj.github.io/node-red-contrib-home-assistant-websocket';
const INSTALLATION_URL = `${DOCS_URL}/custom-integration/`;
const DIAGNOSTICS_URL = `${DOCS_URL}/help/diagnostics.html`;
const RELEASES_URL = 'https://github.com/zachowj/hass-node-red/releases';

export function companionReleasesLink() {
    return alertLink(RELEASES_URL, 'update_link');
}

function alertLink(url: string, textId: string): HTMLAnchorElement {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const icon = document.createElement('i');
    icon.className = 'fa fa-external-link external-link';
    link.append(
        i18n(`home-assistant.ui.integration_alert.${textId}`),
        ' ',
        icon,
    );

    return link;
}

function buildAlertContent(
    state: IntegrationAlertState,
    minVersion: string,
    currentVersion: string,
): (Node | string)[] {
    const message = i18n(
        `home-assistant.ui.integration_alert.${state}`,
        state === IntegrationAlertState.Outdated
            ? { minVersion, currentVersion }
            : undefined,
    );
    const lineBreak = () => document.createElement('br');

    switch (state) {
        case IntegrationAlertState.NotLoaded:
            return [
                message,
                lineBreak(),
                alertLink(INSTALLATION_URL, 'installation_link'),
                ' · ',
                alertLink(DIAGNOSTICS_URL, 'diagnostics_link'),
            ];
        case IntegrationAlertState.Outdated:
            return [
                message,
                lineBreak(),
                alertLink(RELEASES_URL, 'update_link'),
            ];
        default:
            return [message];
    }
}

function renderAlert(type: IntegrationNodeType) {
    alertNodeType = type;
    const minVersion = NodeMinIntegraionVersion[type];
    const currentVersion = getIntegrationVersion();
    const state = getIntegrationAlertState({
        serverId: getServerId(),
        currentVersion,
        minVersion,
        entityConfig: isEntityNode()
            ? { selected: Boolean(getEntityConfigId()) }
            : undefined,
    });

    const alert =
        document.getElementById('integrationAlert') ??
        prependAlert('integrationAlert');

    // Without data there's no telling; the no-data warning stands in for it
    const serverId = getServerId();
    unwatchData?.();
    unwatchData = undefined;
    const awaitingData =
        state === IntegrationAlertState.NotLoaded &&
        !!serverId &&
        !getStore(serverId, 'entities');
    if (awaitingData) {
        const event = changeEvent(serverId, 'entities');
        const rerender = () => renderAlert(type);
        changes.addEventListener(event, rerender);
        unwatchData = () => changes.removeEventListener(event, rerender);
    }

    alert.hidden = state === IntegrationAlertState.Ok || awaitingData;
    alert.replaceChildren(
        ...(alert.hidden
            ? []
            : buildAlertContent(state, minVersion, currentVersion)),
    );
}

// TODO: Can be removed when all nodes are migrated to Typescript
function toggleExposeAs() {
    const row = findField('exposeAsEntityConfig')?.closest<HTMLElement>(
        'div.form-row',
    );
    if (row) row.style.display = isIntegrationLoaded() ? '' : 'none';
}
