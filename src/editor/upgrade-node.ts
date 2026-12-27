import {
    type FlowNode,
    repointScope,
    upgradeNode,
} from '@ha-websocket/migrations';
import { EditorNodeInstance, EditorRED } from 'node-red';

import { i18n } from './i18n';
import { HassNodeProperties } from './types';

declare const RED: EditorRED;

type EditorNode = EditorNodeInstance<HassNodeProperties>;

interface Link {
    source: { id: string };
    sourcePort: number;
    target: { id: string };
}

export interface EditorUpgrade {
    /** The node as it is now, which is a new one after a conversion. */
    node: EditorNode;
    /** Why the node was left unchanged. */
    warning?: string;
    /**
     * The node was converted inside a subflow, so Home Assistant gets a new
     * entity, shared by all instances of the subflow.
     */
    sharedEntity?: boolean;
}

/** Node-RED throws on a change to a node whose flow or subflow is locked. */
function isLocked(flowId: string): boolean {
    // @ts-expect-error - the types leave out the parameter
    const flow = RED.nodes.workspace(flowId) ?? RED.nodes.subflow(flowId);
    return Boolean((flow as { locked?: boolean } | undefined)?.locked);
}

const editorIds = {
    has: (id: string) =>
        Boolean(RED.nodes.node(id)) || Boolean(RED.nodes.group(id)),
};

/**
 * Migrates a node and applies its conversion, if it has one, in the editor. The
 * package decides what both of them are.
 */
export function upgradeEditorNode(node: EditorNode): EditorUpgrade {
    const data = RED.nodes.convertNode(node, false) as unknown as FlowNode;
    if (isLocked(data.z)) {
        return {
            node,
            warning: i18n('home-assistant.ui.migrations.locked_flow'),
        };
    }
    const inSubflow = Boolean(RED.nodes.subflow(data.z));
    const result = upgradeNode(data, editorIds);

    if (result.entry?.kind === 'failed') {
        return { node, warning: result.entry.error };
    }
    if (result.entry?.kind === 'skipped') {
        return {
            node,
            warning: i18n('home-assistant.ui.migrations.newer_release'),
        };
    }
    if (result.entityConfig) {
        return {
            node: replaceNode(node, result.node, result.entityConfig),
            ...(inSubflow && { sharedEntity: true }),
        };
    }

    update(node, data, result.node);

    return { node };
}

function update(node: EditorNode, before: FlowNode, after: FlowNode) {
    const target = node as unknown as FlowNode;
    for (const key of Object.keys(before)) {
        // Deprecated properties that the migrations removed
        if (!(key in after)) delete target[key];
    }
    // The editor keeps wires as links, not on the node
    const properties = { ...after };
    delete properties.wires;
    Object.assign(target, properties, { changed: true });
    RED.editor.updateNodeProperties(node);
}

const replaced = new WeakSet<object>();

/** Whether a conversion has put another node in the place of `node`. */
export const wasReplaced = (node: object) => replaced.has(node);

/**
 * Deals with the removed node: version checks and an open edit dialog can still
 * hold it, and must neither convert it again nor read its old schema.
 */
function retireOldNode(oldNode: FlowNode, data: FlowNode) {
    if (data.type === oldNode.type) {
        const properties = { ...data };
        delete properties.id;
        delete properties.wires;
        Object.assign(oldNode, properties);
    } else {
        replaced.add(oldNode);
    }
}

/**
 * Swaps `oldNode` for the converted `data`, and makes what referred to it by id
 * refer to the new one. The entity config has the old id, so `oldNode` has to
 * go first.
 */
function replaceNode(
    oldNode: EditorNode,
    data: FlowNode,
    entityConfig: FlowNode,
): EditorNode {
    const { id: oldId, g, w, h } = oldNode as unknown as FlowNode;
    // @ts-expect-error - function is not defined in types
    const outgoing: Link[] = RED.nodes.getNodeLinks(oldId);
    // @ts-expect-error - function is not defined in types
    const incoming: Link[] = RED.nodes.getNodeLinks(oldId, 1);
    // A node wired to itself is in both
    const links = new Set([...outgoing, ...incoming]);

    const group = g ? RED.nodes.group(g) : undefined;
    // Or Node-RED takes the entity config to be in the group
    if (group) RED.group.removeFromGroup(group, oldNode as any);
    RED.nodes.remove(oldId);
    retireOldNode(oldNode as unknown as FlowNode, data);
    RED.nodes.import([entityConfig, { ...data, wires: [] }] as any);

    const node = RED.nodes.node(data.id) as unknown as EditorNode;
    // The import put it on the active tab
    RED.nodes.moveNodeToTab(node as any, data.z);
    // Sized like the node it replaces until drawn, for the group's outline
    Object.assign(node, { w, h, changed: true });
    if (group) RED.group.addToGroup(group, node as any);

    const end = (port: { id: string }) => (port.id === oldId ? node : port);
    for (const link of links) {
        RED.nodes.addLink({
            ...link,
            source: end(link.source),
            target: end(link.target),
        } as any);
    }
    // Status, catch and complete nodes
    RED.nodes.eachNode(((other: FlowNode) => {
        if (other.scope?.includes(oldId)) {
            other.scope = repointScope(
                other.scope,
                new Map([[oldId, data.id]]),
            );
            Object.assign(other, { changed: true, dirty: true });
        }
    }) as any);
    RED.view.redraw(true);

    return node;
}
