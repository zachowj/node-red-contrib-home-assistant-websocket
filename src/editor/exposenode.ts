import { EditorRED } from 'node-red';

import { NO_VERSION, NodeType, ValueIntegrationMode } from '../const';
import { SentenceMode } from '../nodes/sentence/const';
import { changeEvent, changes, getStore } from './data';
import { i18n } from './i18n';
import { initNoDataAlert } from './noDataAlert';
import { HassExposedConfig, HassNodeProperties } from './types';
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

// Triggered on document with the server id when a companion version arrives
const INTEGRATION_VERSION_EVENT = 'haIntegrationVersion';

const version: { [serverId: string]: string } = {};
// Node type whose integration alert is shown in the open edit dialog
let alertNodeType: IntegrationNodeType | undefined;
// Stops waiting for the server's first data
let unwatchData: (() => void) | undefined;

export function updateIntegration(topic: string, msg: any) {
    const parts = topic.split('/');
    const serverId = parts[2];
    version[serverId] = msg.version;
    $(document).trigger(INTEGRATION_VERSION_EVENT, [serverId]);

    if (
        alertNodeType &&
        $('#integrationAlert').length &&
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

function getEntityConfigId(editorNode?: {
    entityConfig?: string;
    server?: string;
}): string | undefined {
    // Prefer live edit-dialog fields when present
    const $field = $('#node-input-entityConfig');
    const entityConfigFromDialog = $field.val() as string | undefined;

    if (entityConfigFromDialog && entityConfigFromDialog !== '_ADD_') {
        return entityConfigFromDialog;
    }
    if (editorNode?.entityConfig) {
        return editorNode.entityConfig;
    }
    // In an open dialog, an empty or "Add new" field means nothing is
    // selected; don't fall back to the saved entity config
    if ($field.length && !editorNode) {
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
    let selectedServer = $('#node-input-server').val() as string | undefined;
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
    const event = `${INTEGRATION_VERSION_EVENT}.${name}`;
    $(document)
        .off(event)
        .on(event, (_e, serverId: string) => handler(serverId));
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
    const $available = $('#node-input-available');
    if ($available.length) {
        available = ($('#node-input-available').val() as string) ?? available;
        availableType =
            ($('#node-input-availableType').val() as string) ?? availableType;
    } else if (editorNode) {
        available = available ?? editorNode.available;
        availableType = availableType ?? editorNode.availableType;
    }

    // Only set mode uses, and shows, Available
    const mode = $available.length
        ? $('#node-input-mode').val()
        : editorNode?.mode;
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
    const $available = $('#node-input-available');
    const update = () => {
        const companionOk = validateAvailableCompanion(minVersion);

        if (!$('#availableCompanionAlert').length) {
            const alertText = `
            <div id="availableCompanionAlert" class="ui-state-error ha-alert-box">
                Available settings other than <code>bool</code>/<code>true</code> require the
                <a href="https://github.com/zachowj/hass-node-red" target="_blank" rel="noopener noreferrer">
                Node-RED custom integration version ${minVersion}+
                <i class="fa fa-external-link external-link"></i></a>.
            </div>`;
            $('#dialog-form').prepend(alertText);
        }

        $('#availableCompanionAlert').toggle(
            isIntegrationLoaded() && !companionOk,
        );
    };

    $available.on('change', update);
    $('#node-input-availableType').on('change', update);
    $('#node-input-mode').on('change', update);
    update();
}

export function init(n: HassNodeProperties) {
    node = n;
    alertNodeType = undefined;
    const type = 'type' in node && (node.type as unknown as NodeType);
    render();
    // Entity nodes have no server row, so `haServer.init` isn't called for them
    if (isEntityNode()) initNoDataAlert();

    $('#node-input-server, #node-input-entityConfig').on('change', () => {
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
                {
                    const mode = $('#node-input-mode').val() as SentenceMode;
                    $('#exposed-as-row').toggle(mode === SentenceMode.Trigger);
                    renderAlert(type);
                }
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
    });

    if (isEntityNode()) {
        $('#node-input-mode').on('change', toggleExposeAsForListenMode);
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
        default:
            renderEventNode();
    }
}

// TODO: Can be removed when all nodes are migrated to Typescript
function renderEventNode() {
    const $row = $('<div />', {
        id: 'exposeToHa',
        class: `form-row checkbox-option${
            'type' in node && node.type === 'trigger-state' ? '-left' : ''
        }`,
    });
    $('<input />', {
        type: 'checkbox',
        id: 'node-input-exposeToHomeAssistant',
        checked: node.exposeToHomeAssistant,
    })
        .on('change', function () {
            $('#haConfigRow').toggle(
                $('#node-input-exposeToHomeAssistant').is(':checked') === true,
            );
        })
        .appendTo($row);
    $('<label />', {
        for: 'node-input-exposeToHomeAssistant',
        text: 'Expose to Home Assistant',
    }).appendTo($row);
    const $configRow = $('<div />', {
        class: 'form-row',
        id: 'haConfigRow',
    });
    const $configList = $('<ol />', { id: 'haConfig' }).appendTo($configRow);

    // set default for nodes created before exposeToHomeAssistant was aded
    const haConfig = node.haConfig || [
        { property: 'name', value: '' },
        { property: 'icon', value: '' },
    ];
    $configList
        .editableList({
            addButton: false,
            header: $('<div>Home Assistant Config (optional)</div>'),
            addItem: function (container, index, data: HassExposedConfig) {
                const $row = $('<div />').appendTo(container);
                const $label = $('<label>').appendTo($row);
                $('<span>')
                    .text(data.property.replace(/_/g, ' '))
                    .appendTo($label);

                $('<input />', {
                    type: 'hidden',
                    name: 'property',
                    value: data.property,
                }).appendTo($label);

                $('<input />', {
                    type: 'text',
                    name: 'value',
                    value: data.value,
                })
                    .attr('autocomplete', 'disable')
                    .appendTo($label);
            },
        })
        .editableList('addItems', haConfig);

    $('#dialog-form').append($row).append($configRow);
    $('#node-input-exposeToHomeAssistant').trigger('change');
}

export function getValues() {
    const arr: { property: string; value: string }[] = [];
    $('#haConfig')
        .editableList('items')
        .each(function () {
            const $row = $(this);
            arr.push({
                property: $row.find('input[name=property]').val() as string,
                value: $row.find('input[name=value]').val() as string,
            });
        });

    return arr;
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

function alertLink(url: string, textId: string) {
    return $('<a />', {
        href: url,
        target: '_blank',
        rel: 'noopener noreferrer',
    })
        .text(i18n(`home-assistant.ui.integration_alert.${textId}`))
        .append(' <i class="fa fa-external-link external-link"></i>');
}

function buildAlertContent(
    state: IntegrationAlertState,
    minVersion: string,
    currentVersion: string,
): JQuery[] {
    const message = $('<span />').text(
        i18n(
            `home-assistant.ui.integration_alert.${state}`,
            state === IntegrationAlertState.Outdated
                ? { minVersion, currentVersion }
                : undefined,
        ),
    );

    switch (state) {
        case IntegrationAlertState.NotLoaded:
            return [
                message,
                $('<br />'),
                alertLink(INSTALLATION_URL, 'installation_link'),
                $('<span> · </span>'),
                alertLink(DIAGNOSTICS_URL, 'diagnostics_link'),
            ];
        case IntegrationAlertState.Outdated:
            return [
                message,
                $('<br />'),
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

    let $alert = $('#integrationAlert');
    if (!$alert.length) {
        $alert = $('<div />', {
            id: 'integrationAlert',
            class: 'ui-state-error ha-alert-box',
        });
        $('#dialog-form').prepend($alert);
    }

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

    if (state === IntegrationAlertState.Ok || awaitingData) {
        $alert.empty().hide();
        return;
    }

    $alert
        .empty()
        .append(buildAlertContent(state, minVersion, currentVersion))
        .show();
}

export function toggleExposeAsForListenMode() {
    const mode = $('#node-input-mode').val() as ValueIntegrationMode;
    $('#exposed-as-row').toggle(mode === ValueIntegrationMode.Listen);
}

// TODO: Can be removed when all nodes are migrated to Typescript
function toggleExposeAs() {
    $('#node-input-exposeAsEntityConfig')
        .closest('div.form-row')
        .toggle(isIntegrationLoaded());

    // TODO: remove after typescript conversion done
    if (!isIntegrationLoaded()) {
        $('#node-input-exposeToHomeAssistant')
            .prop('checked', false)
            .trigger('change');
    }
    $('#exposeToHa').toggle(isIntegrationLoaded());
}
