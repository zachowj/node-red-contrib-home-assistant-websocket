import { NodeMessage } from '../../types/nodes';
import ExposedOutputController from '../exposedNode/ExposedOutputController';
import { Provides } from '../services/TypedInputService';
import { ValueChange, ValueEntityNode } from './types';

/** Listen mode of a value entity node. */
export default class ValueEntityOutputController extends ExposedOutputController<
    ValueEntityNode,
    Provides<'value' | 'previousValue' | 'attributes'>
> {
    public async onValueChange(
        ...[value, previousValue, attributes]: ValueChange
    ) {
        if (!this.isEnabled || (typeof value === 'number' && isNaN(value))) {
            return;
        }

        const message: NodeMessage = {};

        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                value,
                previousValue,
                attributes,
            },
        );
        this.status.setSuccess(value === undefined ? undefined : String(value));
        this.node.send(message);
    }
}
