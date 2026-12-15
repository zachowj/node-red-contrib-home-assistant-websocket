import { EditorNodeInstance, EditorRED } from 'node-red';

import { NodeType } from '../const';
import { migrate } from '../helpers/migrate';
import {
    convertEntityNode,
    convertEventNode,
    EntityProperties,
} from './convert-entity';
import { i18n } from './i18n';
import { HassNodeProperties } from './types';
import {
    Conversion,
    getConversion,
    groupUpgradeNodes,
    UpgradeNode,
} from './upgradeList';

type NodeCallback = (n: object) => boolean;

declare const RED: EditorRED;
let $upgradeHaNode: JQuery<HTMLElement>;

export function versionCheck() {
    const selection = RED.view.selection();
    const node = selection
        ?.nodes?.[0] as EditorNodeInstance<HassNodeProperties>;
    if (node && isHomeAssistantNode(node) && !isCurrentVersion(node)) {
        migrateNode(node);
        RED.nodes.dirty(true);
        RED.notify(i18n('home-assistant.ui.migrations.node_schema_updated'));
    }
}

// This is used when nodes are opened in the editor from sources other than the workspace
// e.g. search results, configuration list
export function versionCheckOnEditPrepare(
    node: EditorNodeInstance<HassNodeProperties>,
) {
    if (!isHomeAssistantNode(node) || isCurrentVersion(node)) return;

    node = migrateNode(node);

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
    const data = RED.nodes.convertNode(node, false) as HassNodeProperties;

    // TODO: Remove for version 1.0
    const haConfig =
        getConversion({
            type: node.type as unknown as string,
            version: node.version,
            exposeToHomeAssistant: node.exposeToHomeAssistant,
            haConfig: data.haConfig,
        }) === NodeType.EntityConfig
            ? data.haConfig
            : undefined;

    const migratedData: HassNodeProperties = migrate(data);

    // TODO: Remove for version 1.0
    if ('type' in migratedData && migratedData.type === NodeType.Entity) {
        convertEntityNode(migratedData as unknown as EntityProperties);
    } else if (haConfig) {
        convertEventNode(migratedData as unknown as EntityProperties, haConfig);
    }

    let key: keyof HassNodeProperties;
    for (key in migratedData) {
        if (migratedData[key] === undefined) {
            // remove deprecated properties
            delete node[key];
        } else {
            // @ts-expect-error - DefinitelyTyped has properties marked as never
            node[key] = migratedData[key];
        }
    }

    // @ts-expect-error - DefinitelyTyped incorrectly defines the property
    node.changed = true;
    RED.editor.updateNodeProperties(node);
    refreshUpgradeButton();

    return node;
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
    nodes.forEach((n) => migrateNode(n));
    RED.nodes.dirty(true);
    RED.notify(i18n('home-assistant.ui.migrations.all_nodes_updated'));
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

// Turn string into camel case and append the string 'Version'
function capitalizeNodeType(type: string) {
    const str = type
        .split('-')
        .reduce(
            (acc: string[], cur, index) =>
                acc.concat(
                    `${index ? cur[0].toUpperCase() : cur[0]}${cur.slice(1)}`,
                ),
            [],
        )
        .join('');

    return `${str}Version`;
}

export function isCurrentVersion(node: EditorNodeInstance<HassNodeProperties>) {
    const currentVersion = RED.settings.get<number>(
        capitalizeNodeType(node.type as unknown as string),
        -1,
    );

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

function toUpgradeNode(
    node: EditorNodeInstance<HassNodeProperties>,
): UpgradeNode {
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
            node as unknown as Parameters<typeof getConversion>[0],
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
        getOldNodes().map(toUpgradeNode),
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
