import ExposeAsMixin from '../../common/controllers/ExposeAsMixin';
import OutputController from '../../common/controllers/OutputController';
import InputEntityIntegration from '../../common/integration/InputEntityIntegration';
import { Provides } from '../../common/services/TypedInputService';
import { NodeMessage } from '../../types/nodes';
import { TimeEntityNode } from '.';

const ExposeAsController = ExposeAsMixin(
    OutputController<TimeEntityNode, Provides<'value' | 'previousValue'>>,
);
export default class TimeEntityOutputController extends ExposeAsController {
    protected integration?: InputEntityIntegration;
    // Triggers when a entity value changes in Home Assistant
    public async onValueChange(value: string, previousValue?: string) {
        if (!this.isEnabled) return;

        const message: NodeMessage = {};
        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                value,
                previousValue,
            },
        );

        // inject value so colons are not removed
        this.status.setSuccess(['__value__', { value }]);
        this.node.send(message);
    }
}
