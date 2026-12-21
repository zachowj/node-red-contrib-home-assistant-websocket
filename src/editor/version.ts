import { type FlowNode, getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeInstance, EditorRED } from 'node-red';

import { NodeType } from '../const';
import { i18n } from './i18n';
import { HassNodeProperties } from './types';
import { upgradeEditorNode, wasReplaced } from './upgrade-node';
import {
    Conversion,
    getConversion,
    groupUpgradeNodes,
    UpgradeListEntry,
} from './upgradeList';

type NodeCallback = (n: object) => boolean;

declare const RED: EditorRED;
let $upgradeHaNode: JQuery<HTMLElement>;

export function versionCheck() {
    const selection = RED.view.selection();
    const node = selection
        ?.nodes?.[0] as EditorNodeInstance<HassNodeProperties>;
    if (node && isHomeAssistantNode(node) && !isCurrentVersion(node)) {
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
        RED.tray.close();
        return;
    }
    if (!isHomeAssistantNode(node) || isCurrentVersion(node)) return;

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
    RED.tray.close();
    RED.notify(i18n('home-assistant.ui.migrations.node_schema_updated'));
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

function getOldNodes() {
    const nodes: EditorNodeInstance<HassNodeProperties>[] = [];
    const checkMigrate = (node: EditorNodeInstance<HassNodeProperties>) => {
        if (isHomeAssistantNode(node) && !isCurrentVersion(node)) {
            nodes.push(node);
        }
    };
    RED.nodes.eachNode(checkMigrate as NodeCallback);
    RED.nodes.eachConfig(checkMigrate as NodeCallback);

    return nodes;
}

function migrateAllNodes() {
    // Get all nodes then iterate over them to avoid stopping if one is removed
    const nodes = getOldNodes();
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

export function migrateAllNodesConfirm() {
    const namespace = 'home-assistant.ui.migrations';
    const ok = i18n(`${namespace}.button_ok`);
    const cancel = i18n(`${namespace}.button_cancel`);
    renderUpgradeList($('#ha-upgrade-list'));
    $('#ha-dialog-confirm').dialog({
        resizable: false,
        height: 'auto',
        width: 500,
        modal: true,
        // keep the focus off the list, which would otherwise scroll to a row
        open: function () {
            $(this)
                .parent()
                .find('.ui-dialog-buttonpane button')
                .first()
                .focus();
        },
        buttons: {
            [ok]: function () {
                $(this).dialog('close');
                migrateAllNodes();
            },
            [cancel]: function () {
                $(this).dialog('close');
            },
        },
    });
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
    createElements();
    $upgradeHaNode = $('#upgrade-ha-node');
    $upgradeHaNode.hide();
    $upgradeHaNode.on('click', migrateAllNodesConfirm);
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

let refreshPending = false;

// Deferred so that an import or a deletion of many nodes counts them only once
function refreshUpgradeButton() {
    if (refreshPending) return;

    refreshPending = true;
    setTimeout(() => {
        refreshPending = false;
        const count = getOldNodes().length;
        $upgradeHaNode.find('.ha-upgrade-count').text(`(${count})`);
        $upgradeHaNode.toggle(count > 0);
    });
}

function toUpgradeListEntry(
    node: EditorNodeInstance<HassNodeProperties>,
): UpgradeListEntry {
    const type = node.type as unknown as string;
    const { paletteLabel } = getDefinition(node);

    return {
        id: node.id,
        label: RED.utils.getNodeLabel(node, node.id),
        typeLabel:
            (typeof paletteLabel === 'function'
                ? paletteLabel.call(node)
                : paletteLabel) ?? type,
        flowId: isConfigNode(node) ? undefined : node.z,
        conversion: getConversion(
            RED.nodes.convertNode(node, false) as unknown as FlowNode,
        ),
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

function renderUpgradeList($list: JQuery<HTMLElement>) {
    $list.empty();
    const groups = groupUpgradeNodes(
        getOldNodes().map(toUpgradeListEntry),
        getFlows(),
    );
    for (const group of groups) {
        $('<div class="ha-upgrade-heading">')
            .text(
                group.heading ??
                    i18n('home-assistant.ui.migrations.config_nodes'),
            )
            .appendTo($list);
        const $rows = $('<ul>').appendTo($list);
        for (const node of group.nodes) {
            const $row = node.flowId
                ? $('<a href="#">').on('click', (event) => {
                      event.preventDefault();
                      $('#ha-dialog-confirm').dialog('close');
                      RED.view.reveal(node.id);
                  })
                : $('<span>');
            $row.append($('<span>').text(node.label));
            $('<span class="ha-upgrade-type">')
                .text(node.typeLabel)
                .appendTo($row);
            if (node.conversion) {
                $('<span class="ha-upgrade-conversion">')
                    .text(conversionText(node.conversion))
                    .appendTo($row);
            }
            $('<li>').append($row).appendTo($rows);
        }
    }
}

function createElements() {
    const namespace = 'home-assistant.ui.migrations';
    const title = i18n(`${namespace}.title`);
    const warning = i18n(`${namespace}.warning`);
    const message = i18n(`${namespace}.message`);
    const buttonLabel = i18n(`${namespace}.button_label`);
    const attention = i18n('home-assistant.ui.notifications.attention');

    const $dialogHtml = $.parseHTML(
        `<div id="ha-dialog-confirm" title="${title}">
            ${message}
            <div id="ha-upgrade-list"></div>
            <div class="ui-state-error ha-alert-box"><strong>${attention}:</strong> ${warning}</div>
        </div>`,
    );
    const $buttonHtml = $.parseHTML(
        `<li><button id="upgrade-ha-node"><i class="fa fa-refresh"></i> ${buttonLabel} <span class="ha-upgrade-count"></span></button></li>`,
    );
    $('body').append($dialogHtml);
    $('#red-ui-header .red-ui-header-toolbar').prepend($buttonHtml);
}
