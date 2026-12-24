import { NodeMessage } from '../../types/nodes';
import ExposeAsMixin from '../controllers/ExposeAsMixin';
import OutputController from '../controllers/OutputController';
import { Provides } from '../services/TypedInputService';
import { ValueChange, ValueEntityModuleNode } from './ValueRule';

const ExposeAsController = ExposeAsMixin(
    OutputController<
        ValueEntityModuleNode,
        Provides<'value' | 'previousValue' | 'attributes'>
    >,
);

/** Listen mode of a value entity node. */
export default class ValueEntityOutputController extends ExposeAsController {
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
