import { EditorRED } from 'node-red';

declare const RED: EditorRED;

/**
 * Whether a node's flow is locked: Node-RED then throws on a change to the node
 * and won't open its editor. Subflows can't be locked.
 */
export function isLocked(node: { z?: string } | null | undefined): boolean {
    return Boolean(node?.z && RED.nodes.workspace(node.z)?.locked);
}
