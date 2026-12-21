import type { FlowNode } from './upgradeFlow';

type Port = { wires?: { id: string }[] };

/**
 * Makes everything in the flow that refers to a flow node by id use its new
 * one. Changes the nodes it is given.
 */
export function repoint(flow: FlowNode[], newIds: Map<string, string>): void {
    const to = (id: string) => newIds.get(id) ?? id;
    const repointPorts = (ports: Port[] = []) => {
        for (const port of ports) {
            for (const wire of port.wires ?? []) wire.id = to(wire.id);
        }
    };

    for (const node of flow) {
        if (Array.isArray(node.wires)) {
            node.wires = node.wires.map((port) =>
                Array.isArray(port) ? port.map(to) : port,
            );
        }
        if (node.type === 'group' && Array.isArray(node.nodes)) {
            node.nodes = node.nodes.map(to);
        }
        // status, catch and complete nodes
        if (Array.isArray(node.scope)) node.scope = node.scope.map(to);
        if (node.type === 'subflow') {
            repointPorts(node.in);
            repointPorts(node.out);
            if (node.status) repointPorts([node.status]);
        }
    }
}
