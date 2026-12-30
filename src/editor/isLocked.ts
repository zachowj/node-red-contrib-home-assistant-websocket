import { EditorRED } from 'node-red';

declare const RED: EditorRED;

/**
 * Whether a node's flow is locked: Node-RED then throws on a change to the node
 * and won't open its editor. Subflows can't be locked.
 */
export function isLocked(node: { z?: string } | null | undefined): boolean {
    // @ts-expect-error - the types leave out the parameter
    const flow = node?.z ? RED.nodes.workspace(node.z) : undefined;
    return Boolean((flow as { locked?: boolean } | undefined)?.locked);
}
