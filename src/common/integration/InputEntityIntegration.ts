import { COMPANION_MIN_VERSION_INPUT_ENTITY } from '../../const';
import { RED } from '../../globals';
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
                    RED._('home-assistant.error.storing_value', {
                        error: getErrorData(err).error.message,
                    }),
                );
            });
        } else {
            // Older companions show the value once it's sent back
            this.updateValue(value).catch((err) => {
                this.entityConfigNode.error(
                    RED._('home-assistant.error.updating_entity', {
                        error: getErrorData(err).error.message,
                    }),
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
                RED._('home-assistant.error.entity_sync_incomplete', {
                    event: JSON.stringify(evt),
                }),
            );
            return;
        }
        this.#storeValue(entry.value, version).catch((err) => {
            this.entityConfigNode.error(
                RED._('home-assistant.error.storing_value', {
                    error: getErrorData(err).error.message,
                }),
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

    /**
     * Send the value, and availability when given, then store what Home
     * Assistant got
     */
    public async updateValue(value: string | number, available?: boolean) {
        await this.#assertIntegrationLoaded();
        const payload = this.getEntityPayload(value, undefined, available);
        const reply = await this.homeAssistant.websocket.send(payload);
        const version = this.#companionKeepsVersions()
            ? this.#checkVersion(
                  (reply as { version?: unknown } | null)?.version,
                  'nodered/entity reply',
              )
            : undefined;
        // available is left out for companions that don't accept it
        await this.#storeValue(value, version, payload.available);
    }

    /** Send availability on its own, keeping the value */
    public async updateAvailable(available: boolean) {
        await this.#assertIntegrationLoaded();
        // Older companions clear the value on an update without a state
        if (!this.companionSupportsAvailable()) {
            throw new InputError(
                [
                    'home-assistant.error.companion_version_required',
                    {
                        min_version: COMPANION_MIN_VERSION_INPUT_ENTITY,
                        version: this.homeAssistant.integrationVersion,
                    },
                ],
                'home-assistant.status.companion_version',
            );
        }
        await this.homeAssistant.websocket.send(
            this.getEntityPayload(undefined, undefined, available),
        );
        await this.state.setLastPayload({
            ...this.state.getLastPayload(),
            available,
        });
    }

    // Store only what Home Assistant got
    async #assertIntegrationLoaded() {
        if (!(await this.waitForIntegration())) {
            throw new InputError(
                'home-assistant.error.integration_not_loaded',
                'home-assistant.status.error',
            );
        }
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
            RED._('home-assistant.error.invalid_value_version', {
                source,
                version: String(JSON.stringify(version)),
            }),
        );
        return undefined;
    }

    /**
     * Store the value with its version, and availability when given. Without
     * a version, any stored version is dropped, as it was for an older value.
     *
     * A value older than the stored one isn't stored: Home Assistant can send
     * a reply and a newer value_change together, and the reply's value is
     * stored last.
     */
    #storeValue(value: string | number, version?: number, available?: boolean) {
        const previous = this.state.getLastPayload();
        const lastPayload: LastPayloadData = { ...previous };
        if (available !== undefined) {
            lastPayload.available = available;
        }
        if (
            version !== undefined &&
            previous?.version !== undefined &&
            version < previous.version
        ) {
            return this.state.setLastPayload(lastPayload);
        }
        lastPayload.state = value;
        if (version === undefined) {
            delete lastPayload.version;
        } else {
            lastPayload.version = version;
        }
        return this.state.setLastPayload(lastPayload);
    }
}
