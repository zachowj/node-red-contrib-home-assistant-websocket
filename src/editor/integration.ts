import {
    COMPANION_REPOSITORY_URL,
    compareVersion,
} from '@ha-websocket/editor-components/integration';
import { EditorRED } from 'node-red';

import {
    EntityType,
    NO_VERSION,
    NodeType,
    SERVER_ADD,
    ValueIntegrationMode,
} from '../const';
import { prependAlert } from './alert';
import * as haData from './data';
import { findField } from './element';
import { i18n } from './i18n';
import { openInNewTab } from './links';
import { onFieldChange } from './node-red/fields';
import { HassNodeProperties } from './types';

declare const RED: EditorRED;

interface IntegrationNode {
    /** The oldest companion version the node works with. */
    minVersion: string;
    /**
     * Set for an entity node, which gets its server from its entity config:
     * that config's type.
     */
    entityType?: EntityType;
}

/**
 * The nodes that can't work without the Node-RED Companion integration. The
 * others only need it to be exposed to Home Assistant.
 */
export const integrationNodes: Partial<Record<NodeType, IntegrationNode>> = {
    [NodeType.BinarySensor]: {
        minVersion: '1.1.0',
        entityType: EntityType.BinarySensor,
    },
    [NodeType.Button]: { minVersion: '1.0.4', entityType: EntityType.Button },
    [NodeType.Device]: { minVersion: '4.0.2' },
    [NodeType.Number]: { minVersion: '1.3.0', entityType: EntityType.Number },
    [NodeType.Select]: { minVersion: '1.4.0', entityType: EntityType.Select },
    [NodeType.Sentence]: { minVersion: '4.1.0' },
    [NodeType.Sensor]: { minVersion: '1.1.0', entityType: EntityType.Sensor },
    [NodeType.Switch]: { minVersion: '1.1.0', entityType: EntityType.Switch },
    [NodeType.Text]: { minVersion: '1.3.0', entityType: EntityType.Text },
    [NodeType.TimeEntity]: { minVersion: '2.1.0', entityType: EntityType.Time },
    [NodeType.Webhook]: { minVersion: '1.6.0' },
};

// First companion release that reads object_id (the Entity ID field of an
// entity config) from the discovery config
export const ENTITY_ID_MIN_INTEGRATION_VERSION = '5.2.0';

// Fires when a companion version arrives
const versionChanges = new EventTarget();
const INTEGRATION_VERSION_EVENT = 'haIntegrationVersion';
const versionListeners = new Map<string, EventListener>();

export function updateIntegration(
    topic: string,
    msg: { version?: string },
): void {
    const serverId = topic.split('/')[2];
    haData.setIntegrationVersion(
        serverId,
        msg.version === NO_VERSION ? undefined : msg.version,
    );
    versionChanges.dispatchEvent(
        new CustomEvent(INTEGRATION_VERSION_EVENT, { detail: serverId }),
    );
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

/**
 * The server of the open dialog, or of the closed node `editorNode`: its
 * entity config's where it has one.
 */
function getServerId(editorNode?: {
    entityConfig?: string;
    server?: string;
}): string | undefined {
    let selectedServer = findField('server')?.value;
    // the open dialog's field wins; "Add new" there selects nothing
    const field = findField('entityConfig')?.value;
    const entityConfigId =
        field && field !== SERVER_ADD ? field : editorNode?.entityConfig;

    if (entityConfigId) {
        const entity = RED.nodes.node(entityConfigId) as
            { server?: string } | undefined;
        selectedServer = entity?.server;
    } else if (editorNode?.server) {
        selectedServer = editorNode.server;
    }

    return selectedServer === SERVER_ADD ? undefined : selectedServer;
}

function getServerIntegrationVersion(serverId?: string): string | undefined {
    return serverId
        ? haData.getStore(serverId, 'integrationVersion')
        : undefined;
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
    return !!current && !compareVersion(minVersion, current);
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
    const current = getServerIntegrationVersion(getServerId(editorNode));
    return !current || compareVersion(minVersion, current);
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
            alert.innerHTML = i18n(
                'home-assistant.ui.available_companion_alert',
                { version: minVersion, url: COMPANION_REPOSITORY_URL },
            );
            alert.querySelectorAll('a').forEach((link) => {
                openInNewTab(link);
                const icon = document.createElement('i');
                icon.className = 'fa fa-external-link external-link';
                link.append(' ', icon);
            });
        }

        alert.hidden =
            !getServerIntegrationVersion(getServerId()) || companionOk;
    };

    for (const id of ['available', 'availableType', 'mode']) {
        onFieldChange(`#node-input-${id}`, update);
    }
    update();
}
