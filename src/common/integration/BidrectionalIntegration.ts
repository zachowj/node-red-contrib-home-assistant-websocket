import { debugToClient } from '../../helpers/node';
import { SubscriptionUnsubscribe } from '../../types/home-assistant';
import { BaseNode, NodeDone } from '../../types/nodes';
import { isHomeAssistantApiError } from '../errors/HomeAssistantError';
import { NodeEvent } from '../events/Events';
import Integration, {
    IntegrationConstructor,
    IntegrationEvent,
    MessageType,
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

enum Registration {
    Idle,
    InProgress,
    // The integration was loaded again while in progress
    Outdated,
}

export default abstract class BidirectionalIntegration<
    T extends BaseNode,
> extends Integration {
    #registration = Registration.Idle;
    #unsubscribe?: SubscriptionUnsubscribe;

    protected readonly node: T;

    constructor(props: BidirectionalIntegrationConstructor<T>) {
        super(props);

        this.node = props.node;
        this.node.on(NodeEvent.Close, this.onNodeClose.bind(this));
    }

    protected async register(): Promise<void> {
        if (!this.isIntegrationLoaded) {
            this.node.error(this.notInstalledMessage);
            this.status.forEach((status) =>
                status.setFailed('home-assistant.status.error'),
            );
            return;
        }

        if (this.isRegistered) return;
        if (this.#registration !== Registration.Idle) {
            this.#registration = Registration.Outdated;
            return;
        }

        try {
            do {
                this.#registration = Registration.InProgress;
                await this.#subscribe();
            } while (
                this.#isOutdated &&
                !this.state.isClosed() &&
                this.isIntegrationLoaded
            );
        } finally {
            this.#registration = Registration.Idle;
        }
    }

    async #subscribe(): Promise<void> {
        const payload = this.getDiscoveryPayload();

        this.debugToClient('register', payload);

        this.#unsubscribe = undefined;
        let unsubscribe: SubscriptionUnsubscribe;
        try {
            unsubscribe = await this.homeAssistant.websocket.subscribeMessage(
                this.onReceivedMessage.bind(this),
                payload,
                { resubscribe: false },
            );
        } catch (err) {
            if (this.#isOutdated || this.state.isClosed()) return;

            this.status.forEach((status) =>
                status.setFailed('home-assistant.status.error_registering'),
            );
            const message =
                err instanceof Error || isHomeAssistantApiError(err)
                    ? err.message
                    : err;
            this.node.error(
                `Error registering entity. Error Message: ${JSON.stringify(
                    message,
                )}`,
            );
            return;
        }

        if (
            this.#isOutdated ||
            this.state.isClosed() ||
            !this.isIntegrationLoaded
        ) {
            // Home Assistant may have ended it already, which is an error here
            await unsubscribe().catch(() => {});
            return;
        }

        this.#unsubscribe = unsubscribe;
        this.status.forEach((status) =>
            status?.setSuccess('home-assistant.status.registered'),
        );
        this.registered = true;
    }

    get #isOutdated(): boolean {
        return this.#registration === Registration.Outdated;
    }

    protected async unregister(): Promise<void> {
        await this.#unsubscribe?.();
    }

    protected async onNodeClose(removed: boolean, done: NodeDone) {
        this.registered = false;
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
