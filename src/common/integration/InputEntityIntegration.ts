import { companionSupportsInputEntity } from '../../helpers/entityAvailable';
import { HaEvent } from '../../homeAssistant';
import InputError from '../errors/InputError';
import { getErrorData } from '../errors/inputErrorHandler';
import { LastPayloadData } from '../services/StorageService/types';
import State from '../State';
import BidirectionalEntityIntegration, {
    EntitySyncEvent,
    HaEventMessage,
    ValueChangedEvent,
} from './BidirectionalEntityIntegration';
import { EntityMessage } from './EntityIntegration';
import { IntegrationEvent } from './Integration';

export default class InputEntityIntegration extends BidirectionalEntityIntegration {
    protected onHaEventMessage(evt: HaEventMessage) {
        super.onHaEventMessage(evt);

        switch (evt.type) {
            case HaEvent.ValueChange:
                this.#onValueChange(evt);
                break;
            case HaEvent.EntitySync:
                this.#onEntitySync(evt);
                break;
        }
    }

    #onValueChange(evt: ValueChangedEvent) {
        const value = evt.value;
        const previousValue = this.state.getLastPayload()?.state;

        if (this.#companionKeepsVersions()) {
            // The companion has applied the value, so it only needs storing
            this.#storeValue(
                value,
                this.#checkVersion(evt.version, 'value_change'),
            ).catch((err) => {
                this.entityConfigNode.error(
                    `Error storing value. Error Message: ${getErrorData(err).error.message}`,
                );
            });
        } else {
            // Older companions show the value once it's sent back
            this.updateValue(value).catch((err) => {
                this.entityConfigNode.error(
                    `Error updating entity. Error Message: ${getErrorData(err).error.message}`,
                );
            });
        }
        this.entityConfigNode.emit(
            IntegrationEvent.ValueChange,
            value,
            previousValue,
        );
    }

    /** Store a value Node-RED didn't send, without firing Listen nodes */
    #onEntitySync(evt: EntitySyncEvent) {
        const entry = Array.isArray(evt.payload)
            ? evt.payload.find((item) => item?.type === 'state')
            : undefined;
        const version = this.#checkVersion(evt.version, 'entity_sync');
        if (!entry || version === undefined) {
            this.entityConfigNode.error(
                `Ignoring entity_sync without a state and version: ${JSON.stringify(evt)}`,
            );
            return;
        }
        this.#storeValue(entry.value, version).catch((err) => {
            this.entityConfigNode.error(
                `Error storing value. Error Message: ${getErrorData(err).error.message}`,
            );
        });
    }

    protected companionSupportsAvailable(): boolean {
        return companionSupportsInputEntity(
            this.homeAssistant.integrationVersion,
        );
    }

    protected getStateData(state?: State): Partial<EntityMessage> {
        const lastPayload = state?.getLastPayload();
        if (!lastPayload) {
            return {};
        }

        const data: LastPayloadData = { ...lastPayload };
        // Old companions reject unknown keys on discovery
        if (!this.#companionKeepsVersions()) {
            delete data.available;
            delete data.version;
        }
        return data;
    }

    public async updateValue(value: string | number) {
        // Store only what Home Assistant got
        if (!this.isIntegrationLoaded) {
            throw new InputError(
                'home-assistant.error.integration_not_loaded',
                'home-assistant.status.error',
            );
        }
        const reply = await this.homeAssistant.websocket.send(
            this.getEntityPayload(value),
        );
        const version = this.#companionKeepsVersions()
            ? this.#checkVersion(
                  (reply as { version?: unknown } | null)?.version,
                  'nodered/entity reply',
              )
            : undefined;
        await this.#storeValue(value, version);
    }

    #companionKeepsVersions(): boolean {
        return companionSupportsInputEntity(
            this.homeAssistant.integrationVersion,
        );
    }

    /**
     * Return the version if it's valid. Otherwise log it and return
     * undefined: a value without a version loses to Home Assistant's at the
     * next discovery.
     */
    #checkVersion(version: unknown, source: string): number | undefined {
        if (Number.isInteger(version) && (version as number) >= 0) {
            return version as number;
        }
        this.entityConfigNode.error(
            `Home Assistant sent ${source} without a valid value version: ${JSON.stringify(version)}`,
        );
        return undefined;
    }

    /**
     * Store the value with its version. Without one, any stored version is
     * dropped, as it was for an older value.
     */
    #storeValue(value: string | number, version?: number) {
        const lastPayload: LastPayloadData = {
            ...this.state.getLastPayload(),
            state: value,
        };
        if (version === undefined) {
            delete lastPayload.version;
        } else {
            lastPayload.version = version;
        }
        return this.state.setLastPayload(lastPayload);
    }
}
