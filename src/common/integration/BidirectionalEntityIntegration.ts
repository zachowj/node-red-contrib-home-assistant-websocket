import { HaEvent } from '../../homeAssistant/index';
import { SubscriptionUnsubscribe } from '../../types/home-assistant';
import { getErrorData } from '../errors/inputErrorHandler';
import State from '../State';
import EntityIntegration, { EntityMessage } from './EntityIntegration';
import { createHaConfig } from './helpers';
import { MessageType } from './Integration';

export interface TriggerPayload {
    // 0 = all, 1 = first, 2 = second etc.
    // comma separated list of numbers is also possible
    output_path: string;
    message: Record<string, unknown>;
}

interface TriggerEvent {
    type: HaEvent.AutomationTriggered;
    data: TriggerPayload;
}

interface StateChangeEvent {
    type: HaEvent.StateChanged;
    state: boolean;
}

export interface ValueChangedEvent {
    type: HaEvent.ValueChange;
    value: number | string;
    // The value's version, from companion 5.1.0
    version?: number;
}

/** A value Node-RED didn't send, such as a restored one. Fires no Listen nodes */
export interface EntitySyncEvent {
    type: HaEvent.EntitySync;
    version: number;
    payload: { type: string; value: number | string }[];
}

export type HaEventMessage =
    StateChangeEvent | TriggerEvent | ValueChangedEvent | EntitySyncEvent;

export interface StateChangePayload {
    state: boolean;
    changed: boolean;
}

export default class BidirectionalEntityIntegration extends EntityIntegration {
    #unsubscribe?: SubscriptionUnsubscribe;

    protected async register() {
        if (!this.isIntegrationLoaded || this.isRegistered) {
            return;
        }

        const haConfig = createHaConfig(this.entityConfigNode.config.haConfig);

        try {
            const payload = this.getDiscoveryPayload({
                config: haConfig,
                state: this.state,
            });
            this.entityConfigNode.debug(
                `Registering ${this.entityConfigNode.config.entityType} node with Home Assistant`,
            );
            this.#unsubscribe = await this.sendDiscovery(payload, (discovery) =>
                this.homeAssistant.websocket.subscribeMessage(
                    this.onHaEventMessage.bind(this),
                    discovery,
                    { resubscribe: false },
                ),
            );
        } catch (err) {
            this.status.forEach((status) =>
                status.setFailed('home-assistant.status.error_registering'),
            );
            this.entityConfigNode.error(
                `Error registering entity. Error Message: ${getErrorData(err).error.message}`,
            );
            return;
        }
        this.resetHaConfigInContext(haConfig);
        this.status.forEach((status) =>
            status?.setSuccess('home-assistant.status.registered'),
        );

        this.markRegistered();
    }

    protected async unregister() {
        await this.#unsubscribe?.();
        this.#unsubscribe = undefined;
        await super.unregister();
    }

    public async updateHomeAssistant(state?: string | number | boolean) {
        if (!this.isIntegrationLoaded) return;

        const message: EntityMessage = {
            type: MessageType.Entity,
            server_id: this.entityConfigNode.config.server,
            node_id: this.entityConfigNode.id,
            state: state ?? this.state.isEnabled(),
        };

        await this.homeAssistant.websocket.send(message);
    }

    protected onHaEventMessage(evt: HaEventMessage) {
        evt.type ??= HaEvent.StateChanged; // no type prior to 0.20.0
        switch (evt.type) {
            case HaEvent.AutomationTriggered:
                this.entityConfigNode.emit(
                    HaEvent.AutomationTriggered,
                    evt.data,
                );
                break;
            case HaEvent.StateChanged: {
                const previousState = this.state.isEnabled();
                this.state.setEnabled(evt.state);
                this.entityConfigNode.emit(HaEvent.StateChanged, {
                    state: evt.state,
                    changed: evt.state !== previousState,
                });
                this.updateHomeAssistant().catch((err) => {
                    this.entityConfigNode.error(
                        `Error updating entity. Error Message: ${getErrorData(err).error.message}`,
                    );
                });
                break;
            }
        }
    }

    protected getStateData(state?: State): Partial<EntityMessage> {
        if (!state) {
            return {};
        }

        const data: Partial<EntityMessage> = {
            state: state.isEnabled(),
        };

        return data;
    }
}
