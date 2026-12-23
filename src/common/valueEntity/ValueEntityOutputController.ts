import { NodeMessage } from '../../types/nodes';
import ExposeAsMixin from '../controllers/ExposeAsMixin';
import OutputController from '../controllers/OutputController';
import InputEntityIntegration from '../integration/InputEntityIntegration';
import { Provides } from '../services/TypedInputService';
import { EntityValue, ValueEntityNode } from './ValueRule';

const ExposeAsController = ExposeAsMixin(
    OutputController<ValueEntityNode, Provides<'value' | 'previousValue'>>,
);

/** Listen mode of a value entity node. */
export default class ValueEntityOutputController extends ExposeAsController {
    protected integration?: InputEntityIntegration;

    public async onValueChange(
        value: EntityValue,
        previousValue?: EntityValue,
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
            },
        );
        this.status.setSuccess(String(value));
        this.node.send(message);
    }
}
