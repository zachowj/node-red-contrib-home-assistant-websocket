import { debugToClient } from '../../helpers/node';
import { BaseNode, NodeDone } from '../../types/nodes';
import { isHomeAssistantApiError } from '../errors/HomeAssistantError';
import { NodeEvent } from '../events/Events';
import Integration, {
    IntegrationConstructor,
    IntegrationEvent,
    MessageType,
    Registered,
} from './Integration';

export interface IntegrationMessage {
    type: MessageType;
}

export interface DiscoveryMessage extends IntegrationMessage {
    server_id: string;
}

export interface ReceivedMessage {
    data: Record<string, any>;
}

interface BidirectionalIntegrationConstructor<
    T extends BaseNode,
> extends IntegrationConstructor {
    node: T;
}

export default abstract class BidirectionalIntegration<
    T extends BaseNode,
> extends Integration {
    protected readonly node: T;

    constructor(props: BidirectionalIntegrationConstructor<T>) {
        super(props);

        this.node = props.node;
        this.node.on(NodeEvent.Close, this.onNodeClose.bind(this));
    }

    protected get logNode(): BaseNode {
        return this.node;
    }

    protected async sendRegistration(): Promise<Registered> {
        const payload = this.getDiscoveryPayload();

        this.debugToClient('register', payload);

        const unsubscribe = await this.homeAssistant.websocket.subscribeMessage(
            this.onReceivedMessage.bind(this),
            payload,
            { resubscribe: false },
        );

        return { unsubscribe };
    }

    protected getRegistrationErrorMessage(err: unknown): string {
        const message =
            err instanceof Error || isHomeAssistantApiError(err)
                ? err.message
                : err;
        return JSON.stringify(message);
    }

    protected async unregister(): Promise<void> {
        await this.unsubscribe();
    }

    protected async onNodeClose(removed: boolean, done: NodeDone) {
        this.forgetRegistration();
        if (this.isIntegrationLoaded) {
            try {
                await this.unregister();
            } catch (err) {
                done(err as Error);
                return;
            }
        }
        done();
    }

    protected onReceivedMessage(message: ReceivedMessage) {
        this.node.emit(IntegrationEvent.Trigger, message.data);
    }

    protected abstract getDiscoveryPayload(): IntegrationMessage;

    protected debugToClient(topic: string, message: any) {
        debugToClient(this.node, message, topic);
    }
}
