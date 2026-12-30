import { RED } from '../../globals';
import { HaEvent } from '../../homeAssistant/index';
import { getErrorData } from '../errors/inputErrorHandler';
import State from '../State';
import EntityIntegration, {
    EntityMessage,
    EntityValues,
} from './EntityIntegration';
import { MessageType, Registered } from './Integration';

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
    // Read when `values` has no state
    value?: number | string;
    values?: EntityValues;
    // The companion's version of the value
    version?: number;
}

/** A value Node-RED didn't send, such as a restored one. Fires no Listen nodes */
export interface EntitySyncEvent {
    type: HaEvent.EntitySync;
    version: number;
    // Read when `values` has no state
    payload?: { type: string; value: number | string }[];
    values?: EntityValues;
}

export type HaEventMessage =
    StateChangeEvent | TriggerEvent | ValueChangedEvent | EntitySyncEvent;

export interface StateChangePayload {
    state: boolean;
    changed: boolean;
}

export default class BidirectionalEntityIntegration extends EntityIntegration {
    protected async sendRegistration(): Promise<Registered> {
        const haConfig = this.getRegistrationHaConfig();
        const payload = this.getDiscoveryPayload({
            config: haConfig,
            state: this.state,
        });
        this.entityConfigNode.debug(
            `Registering ${this.entityConfigNode.config.entityType} node with Home Assistant`,
        );
        const unsubscribe = await this.sendDiscovery(payload, (discovery) =>
            this.homeAssistant.websocket.subscribeMessage(
                this.onHaEventMessage.bind(this),
                discovery,
                { resubscribe: false },
            ),
        );

        return {
            unsubscribe,
            onRegistered: () => this.onRegistered(haConfig),
        };
    }

    protected async unregister() {
        await this.unsubscribe();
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

        await this.sendEntity(message);
    }

    protected onHaEventMessage(evt: HaEventMessage) {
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
                        RED._('home-assistant.error.updating_entity', {
                            error: getErrorData(err).error.message,
                        }),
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
