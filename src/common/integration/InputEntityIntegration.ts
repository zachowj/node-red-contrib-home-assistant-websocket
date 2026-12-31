import { RED } from '../../globals';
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
import { EntityMessage, EntityValues } from './EntityIntegration';
import { IntegrationEvent } from './Integration';

/** The state in `values`, otherwise in the released key. Null means unknown */
function readState<T>(values: EntityValues | undefined, released: T) {
    return values?.state !== undefined ? values.state : released;
}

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
        const value = readState(evt.values, evt.value);
        const previousValue = this.state.getLastPayload()?.state;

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
        this.entityConfigNode.emit(
            IntegrationEvent.ValueChange,
            value,
            previousValue,
        );
    }

    /** Store a value Node-RED didn't send, without firing Listen nodes */
    #onEntitySync(evt: EntitySyncEvent) {
        const released = Array.isArray(evt.payload)
            ? evt.payload.find((item) => item?.type === 'state')?.value
            : undefined;
        const value = readState(evt.values, released);
        const version = this.#checkVersion(evt.version, 'entity_sync');
        if (value === undefined || version === undefined) {
            this.entityConfigNode.error(
                RED._('home-assistant.error.entity_sync_incomplete', {
                    event: JSON.stringify(evt),
                }),
            );
            return;
        }
        this.#storeValue(value, version).catch((err) => {
            this.entityConfigNode.error(
                RED._('home-assistant.error.storing_value', {
                    error: getErrorData(err).error.message,
                }),
            );
        });
    }

    protected getStateData(state?: State): Partial<EntityMessage> {
        const lastPayload = state?.getLastPayload();
        return lastPayload ? { ...lastPayload } : {};
    }

    /**
     * Send the value, and availability when given, then store what Home
     * Assistant got
     */
    public async updateValue(value: string | number, available?: boolean) {
        await this.#assertIntegrationLoaded();
        const payload = this.getEntityPayload(value, undefined, available);
        const reply = await this.sendEntity(payload);
        const version = this.#checkVersion(
            (reply as { version?: unknown } | null)?.version,
            'nodered/entity reply',
        );
        await this.#storeValue(value, version, available);
    }

    /** Send availability on its own, keeping the value */
    public async updateAvailable(available: boolean) {
        await this.#assertIntegrationLoaded();
        await this.sendEntity(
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
