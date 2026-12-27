import ExposedOutputController from '../../common/exposedNode/ExposedOutputController';
import { Provides } from '../../common/services/TypedInputService';
import { NodeMessage } from '../../types/nodes';
import { DeviceNode } from '.';

interface DeviceTriggerEvent {
    description: string;
}

export default class DeviceTriggerController extends ExposedOutputController<
    DeviceNode,
    Provides<'eventData' | 'triggerId'>
> {
    public async onTrigger(data: DeviceTriggerEvent) {
        if (!this.isEnabled) return;

        const message: NodeMessage = {};

        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                eventData: data,
                triggerId: this.node.config.device,
            },
        );

        this.status.setSuccess(data.description);
        this.node.send(message);
    }
}
