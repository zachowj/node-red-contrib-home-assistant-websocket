import InputOutputController, {
    InputProperties,
} from '../../common/controllers/InputOutputController';
import NoConnectionError from '../../common/errors/NoConnectionError';
import NoIntegrationError from '../../common/errors/NoIntegrationError';
import { MessageType } from '../../common/integration/Integration';
import { Provides } from '../../common/services/TypedInputService';
import { DeviceNode, DeviceNodeProperties } from '.';
import { resolveCapabilities } from './resolveCapabilities';

export default class DeviceAction extends InputOutputController<
    DeviceNode,
    DeviceNodeProperties,
    Provides<'data'>
> {
    async onInput({ message, send, done }: InputProperties) {
        if (!this.homeAssistant?.isConnected) {
            throw new NoConnectionError();
        }

        if (!this.homeAssistant.isIntegrationLoaded) {
            throw new NoIntegrationError();
        }

        const capabilities = await resolveCapabilities(
            this.node.config.capabilities ?? [],
            this.typedInputService,
            message,
        );
        const payload = {
            type: MessageType.DeviceAction,
            action: { ...this.node.config.event, ...capabilities },
        };

        await this.homeAssistant.websocket.send(payload);

        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                data: payload,
            },
        );

        this.status.setSuccess(
            `${this.node.config.event?.domain}.${this.node.config.event?.type}`,
        );
        send(message);
        done();
    }
}
