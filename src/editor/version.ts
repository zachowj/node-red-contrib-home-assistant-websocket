import '@ha-websocket/editor-components/components/HaDialog/HaUpgradeDialog';

import type { UpgradeDialogGroup } from '@ha-websocket/editor-components/components/HaDialog/HaUpgradeDialog';
import {
    openDialog,
    whenNoDialog,
} from '@ha-websocket/editor-components/open-dialog';
import { type FlowNode, getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeInstance, EditorRED } from 'node-red';

import { NodeType } from '../const';
import { show } from './element';
import { i18n, i18nPlain } from './i18n';
import { isLocked } from './isLocked';
import { HassNodeProperties } from './types';
import { upgradeEditorNode, wasReplaced } from './upgrade-node';
import {
    Conversion,
    getConversion,
    getsNotice,
    groupUpgradeNodes,
    UpgradeListEntry,
} from './upgradeList';

type NodeCallback = (n: object) => boolean;

declare const RED: EditorRED;
let upgradeButton: HTMLButtonElement;
let upgradeCount: HTMLElement;

export function versionCheck() {
    const selection = RED.view.selection();
    const node = selection
        ?.nodes?.[0] as EditorNodeInstance<HassNodeProperties>;
    if (node && needsUpgrade(node) && !isLocked(node)) {
        const { node: upgraded, warning, sharedEntity } = migrateNode(node);
        if (warning) {
            notifyNotUpdated([{ node, warning }]);
            return;
        }
        if (sharedEntity) notifySharedEntity([upgraded]);
        RED.nodes.dirty(true);
        RED.notify(i18n('home-assistant.ui.migrations.node_schema_updated'));
    }
}

// This is used when nodes are opened in the editor from sources other than the workspace
// e.g. search results, configuration list
export function versionCheckOnEditPrepare(
    node: EditorNodeInstance<HassNodeProperties>,
) {
    // `versionCheck` replaced the node as this tray was opening
    if (wasReplaced(node)) {
        closeOpeningTray();
        return;
    }
    if (!needsUpgrade(node) || isLocked(node)) return;

    const upgrade = migrateNode(node);
    // Leave the tray open, or reopening the node would try again for ever
    if (upgrade.warning) {
        notifyNotUpdated([{ node, warning: upgrade.warning }]);
        return;
    }
    node = upgrade.node;
    if (upgrade.sharedEntity) notifySharedEntity([node]);

    // the close event will not fire if the editor was already opened
    if (!isHomeAssistantConfigNode(node)) {
        RED.events.on('editor:close', function reopen() {
            RED.events.off('editor:close', reopen);
            RED.editor.edit(node);
        });
    }

    RED.nodes.dirty(true);
    closeOpeningTray();
    RED.notify(i18n('home-assistant.ui.migrations.node_schema_updated'));
}

/**
 * Closes the tray whose `oneditprepare` is running, once Node-RED has finished
 * opening it. Closing destroys the edit panes 250ms later, which a delayed
 * resize of the opening tray must not come after. Node-RED starts that resize's
 * timer two timeouts from now, so closing three from now keeps the order,
 * however long the tray takes to build.
 */
function closeOpeningTray() {
    setTimeout(() => setTimeout(() => setTimeout(() => RED.tray.close())));
}

function migrateNode(node: EditorNodeInstance<HassNodeProperties>) {
    const upgrade = upgradeEditorNode(node);
    refreshUpgradeButton();

    return upgrade;
}

function notifyNotUpdated(
    failures: {
        node: EditorNodeInstance<HassNodeProperties>;
        warning: string;
    }[],
) {
    notifyList(
        i18n('home-assistant.ui.migrations.not_updated'),
        failures.map(
            ({ node, warning }) =>
                `${RED.utils.getNodeLabel(node, node.id)}: ${warning}`,
        ),
    );
}

function notifySharedEntity(nodes: EditorNodeInstance<HassNodeProperties>[]) {
    notifyList(
        i18n('home-assistant.ui.migrations.shared_entity'),
        nodes.map((node) => RED.utils.getNodeLabel(node, node.id)),
    );
}

function notifyList(headingText: string, lines: string[]) {
    const message = document.createElement('div');
    const heading = message.appendChild(document.createElement('p'));
    heading.textContent = headingText;
    const list = message.appendChild(document.createElement('ul'));
    for (const line of lines) {
        list.appendChild(document.createElement('li')).textContent = line;
    }
    RED.notify(message as any, 'warning');
}

function needsUpgrade(node: EditorNodeInstance<HassNodeProperties>) {
    return isHomeAssistantNode(node) && !isCurrentVersion(node);
}

/** The outdated nodes, those on locked flows apart. */
function getOldNodes() {
    const unlocked: EditorNodeInstance<HassNodeProperties>[] = [];
    const locked: EditorNodeInstance<HassNodeProperties>[] = [];
    const checkMigrate = (node: EditorNodeInstance<HassNodeProperties>) => {
        if (needsUpgrade(node)) {
            (isLocked(node) ? locked : unlocked).push(node);
        }
    };
    RED.nodes.eachNode(checkMigrate as NodeCallback);
    RED.nodes.eachConfig(checkMigrate as NodeCallback);

    return { unlocked, locked };
}

function migrateAllNodes() {
    // Get all nodes then iterate over them to avoid stopping if one is removed
    const nodes = getOldNodes().unlocked;
    const upgrades = nodes.map((node) => ({ old: node, ...migrateNode(node) }));
    const failures = upgrades.flatMap(({ old, warning }) =>
        warning ? [{ node: old, warning }] : [],
    );
    const shared = upgrades.flatMap(({ node, sharedEntity }) =>
        sharedEntity ? [node] : [],
    );
    if (shared.length) notifySharedEntity(shared);
    RED.nodes.dirty(true);
    if (failures.length) {
        notifyNotUpdated(failures);
    } else {
        RED.notify(i18n('home-assistant.ui.migrations.all_nodes_updated'));
    }
    RED.view.redraw();
}

function openUpgradeDialog() {
    const text = (key: string) =>
        i18nPlain(`home-assistant.ui.migrations.${key}`);
    const dialog = document.createElement('ha-ws-upgrade-dialog');
    dialog.heading = text('title');
    dialog.labels = {
        message: text('message'),
        attention: i18nPlain('home-assistant.ui.notifications.attention'),
        warning: text('warning'),
        locked: text('locked_flows'),
        upgrade: text('button_ok'),
        cancel: i18nPlain('editor-components.common.cancel'),
    };
    const { unlocked, locked } = getOldNodes();
    dialog.groups = getUpgradeGroups(unlocked);
    dialog.lockedGroups = getUpgradeGroups(locked);
    // Closing gives the focus back and uncovers the notifications, so both wait
    // for it
    const closeThen = (callback: () => void) => {
        dialog.open = false;
        whenNoDialog(callback);
    };
    dialog.addEventListener('upgrade-nodes', () => closeThen(migrateAllNodes));
    dialog.addEventListener('reveal-node', (event) => {
        const { id } = (event as CustomEvent<{ id: string }>).detail;
        closeThen(() => RED.view.reveal(id));
    });
    openDialog(dialog);
}

export function isCurrentVersion(node: EditorNodeInstance<HassNodeProperties>) {
    // A conversion removed it, so there is nothing left to upgrade
    if (wasReplaced(node)) return true;
    // `ha-entity` is retired: at any version it has yet to be converted
    if ((node.type as unknown as NodeType) === NodeType.Entity) return false;

    const currentVersion = getCurrentVersion(node.type as unknown as NodeType);

    // coonfig nodes don't have default vaules set yet at this point
    const nodeVersion =
        isHomeAssistantConfigNode(node) && node.version === undefined
            ? // @ts-expect-error - Use a private property to get the version before the node is initialized
              node._def.defaults.version.value
            : node.version;

    return nodeVersion !== undefined && nodeVersion >= currentVersion;
}

export function isHomeAssistantNode(
    node: EditorNodeInstance<HassNodeProperties>,
) {
    const nodeSet = RED.nodes.registry.getNodeSetForType(
        node.type as unknown as string,
    ) as { module?: string } | undefined;
    return nodeSet?.module === 'node-red-contrib-home-assistant-websocket';
}

function isHomeAssistantConfigNode(
    node: EditorNodeInstance<HassNodeProperties>,
) {
    return (
        node?.type &&
        [
            NodeType.Server,
            NodeType.EntityConfig,
            NodeType.DeviceConfig,
        ].includes(node.type as unknown as NodeType)
    );
}

export function setupMigrations() {
    upgradeButton = document.createElement('button');
    upgradeButton.id = 'upgrade-ha-node';
    show(upgradeButton, false);
    upgradeButton.addEventListener('click', openUpgradeDialog);
    const icon = document.createElement('i');
    icon.className = 'fa fa-refresh';
    upgradeCount = document.createElement('span');
    const label = i18n('home-assistant.ui.migrations.button_label');
    upgradeButton.append(icon, ` ${label} `, upgradeCount);

    const item = document.createElement('li');
    item.append(upgradeButton);
    document
        .querySelector('#red-ui-header .red-ui-header-toolbar')
        ?.prepend(item);
}

export function onNodesAdd(node: EditorNodeInstance<HassNodeProperties>) {
    if (isHomeAssistantNode(node) && !isCurrentVersion(node)) {
        refreshUpgradeButton();
    }
}

export function onNodesRemove(node: EditorNodeInstance<HassNodeProperties>) {
    if (isHomeAssistantNode(node)) {
        refreshUpgradeButton();
    }
}

// A flow locked or unlocked
export function onFlowsChange() {
    refreshUpgradeButton();
}

let refreshPending = false;

// Deferred so that an import or a deletion of many nodes counts them only once
function refreshUpgradeButton() {
    if (refreshPending) return;

    refreshPending = true;
    setTimeout(() => {
        refreshPending = false;
        const count = getOldNodes().unlocked.length;
        upgradeCount.textContent = `(${count})`;
        show(upgradeButton, count > 0);
    });
}

function toUpgradeListEntry(
    node: EditorNodeInstance<HassNodeProperties>,
): UpgradeListEntry {
    const type = node.type as unknown as string;
    const { paletteLabel } = getDefinition(node);
    const data = RED.nodes.convertNode(node, false) as unknown as FlowNode;

    return {
        id: node.id,
        label: RED.utils.getNodeLabel(node, node.id),
        typeLabel:
            (typeof paletteLabel === 'function'
                ? paletteLabel.call(node)
                : paletteLabel) ?? type,
        flowId: isConfigNode(node) ? undefined : node.z,
        conversion: getConversion(data),
        notice: getsNotice(data),
    };
}

function isConfigNode(node: EditorNodeInstance<HassNodeProperties>) {
    return getDefinition(node).category === 'config';
}

// DefinitelyTyped leaves the node definition off a node instance
function getDefinition(node: EditorNodeInstance<HassNodeProperties>) {
    return (
        node as unknown as {
            _def: {
                category?: string;
                paletteLabel?: string | (() => string);
            };
        }
    )._def;
}

function getFlows() {
    const flows: { id: string; label: string }[] = [];
    RED.nodes.eachWorkspace(((flow: { id: string; label: string }) => {
        flows.push({ id: flow.id, label: flow.label });
    }) as unknown as NodeCallback);
    RED.nodes.eachSubflow(((subflow: { id: string; name: string }) => {
        flows.push({ id: subflow.id, label: subflow.name });
    }) as unknown as NodeCallback);

    return flows;
}

const conversionText = (conversion: Conversion) =>
    conversion === NodeType.EntityConfig
        ? i18n('home-assistant.ui.migrations.adds_entity_config')
        : `→ ${conversion.replace('ha-', '').replace('-', ' ')}`;

function getUpgradeGroups(
    oldNodes: EditorNodeInstance<HassNodeProperties>[],
): UpgradeDialogGroup[] {
    return groupUpgradeNodes(oldNodes.map(toUpgradeListEntry), getFlows()).map(
        ({ heading, nodes }) => ({
            heading:
                heading ?? i18n('home-assistant.ui.migrations.config_nodes'),
            nodes: nodes.map((node) => ({
                ...node,
                conversion: node.conversion && conversionText(node.conversion),
                notice: node.notice
                    ? i18nPlain('home-assistant.ui.migrations.may_differ')
                    : undefined,
            })),
        }),
    );
}
