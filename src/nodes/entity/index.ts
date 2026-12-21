import { Node, NodeDef } from 'node-red';

import { RED } from '../../globals';

/**
 * `ha-entity` is retired. It stays registered only because a node of an unknown
 * type stops every flow in the runtime.
 */
export default function entityNode(this: Node, config: NodeDef) {
    RED.nodes.createNode(this, config);
    this.status({
        fill: 'red',
        shape: 'dot',
        text: 'ha-entity.retired.status',
    });
    this.error(RED._('ha-entity.retired.log'));
}
