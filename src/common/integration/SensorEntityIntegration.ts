import { cloneDeep } from 'lodash';

import { RED } from '../../globals';
import { companionSupportsSensorEntityAvailable } from '../../helpers/entityAvailable';
import { getErrorData } from '../errors/inputErrorHandler';
import { LastPayloadData } from '../services/StorageService';
import State from '../State';
import EntityIntegration, { EntityMessage } from './EntityIntegration';
import { Registered } from './Integration';

/** Sensor and binary_sensor: Node-RED holds the state, and can resend it */
export default class SensorEntityIntegration extends EntityIntegration {
    // Numbers the Sets in the order they were made
    #setCount = 0;
    // The number of the Set that each part of the stored value came from
    #storedFrom: { [K in keyof LastPayloadData]?: number } = {};
    // Sends that Home Assistant has yet to answer
    #inFlight = new Set<Promise<unknown>>();
    // Counts the values stored, to spot one stored during a registration
    #storedCount = 0;
    // The count when the stored value was last resent, so it goes only once
    #resentCount = 0;

    protected getStateData(state?: State): Partial<EntityMessage> {
        if (!state) {
            return {};
        }

        let data: Partial<EntityMessage> = {};

        if (this.entityConfigNode.config.resend && state) {
            const lastPayload = state.getLastPayload();
            if (lastPayload) {
                data = { ...lastPayload };
                // Old companions reject unknown `available` on discovery
                if (
                    data.available !== undefined &&
                    !this.companionSupportsAvailable()
                ) {
                    delete data.available;
                }
            }
        }

        return data;
    }

    protected async sendRegistration(): Promise<Registered> {
        this.#dropUnsupportedAvailable();
        return super.sendRegistration();
    }

    // `true` is the default, and what an old companion shows anyway: only
    // losing `false` is worth a warning. Forgotten, so it's warned of once and
    // not at every registration.
    #dropUnsupportedAvailable() {
        const lastPayload = { ...this.state.getLastPayload() };
        if (
            !this.entityConfigNode.config.resend ||
            lastPayload.available !== false ||
            this.companionSupportsAvailable()
        ) {
            return;
        }
        this.entityConfigNode.warn(
            RED._('home-assistant.error.too_old_for_availability'),
        );
        delete lastPayload.available;
        this.state.setLastPayload(lastPayload);
    }

    protected companionSupportsAvailable(): boolean {
        return companionSupportsSensorEntityAvailable(
            this.homeAssistant.integrationVersion,
        );
    }

    protected async register() {
        const storedCount = this.#storedCount;
        await super.register();
        if (this.isRegistered && storedCount !== this.#storedCount) {
            await this.#resendStored();
        }
    }

    protected async forgetRejectedState(rejected: unknown) {
        // A value stored since the discovery was sent isn't the rejected one
        if (this.state.getLastPayload()?.state === rejected) {
            await super.forgetRejectedState(rejected);
        }
    }

    public async updateStateAndAttributes(
        state: any,
        attributes: Record<string, any> | undefined,
        available?: boolean,
    ) {
        const wasRegistered = this.isRegistered;
        const setNumber = ++this.#setCount;
        const sending = super.updateStateAndAttributes(
            state,
            attributes,
            available,
        );
        this.#inFlight.add(sending);
        let payload: EntityMessage;
        try {
            payload = await sending;
        } finally {
            this.#inFlight.delete(sending);
        }
        // Store only what Home Assistant accepted
        this.#store(setNumber, state, attributes, available);
        // Registration finished while this was on its way, maybe too late for
        // Home Assistant to have had an entity to update
        if (!wasRegistered && this.isRegistered) {
            // Not awaited: it lets later Sets land first
            this.#resendStored();
        }

        return payload;
    }

    /**
     * Store a value without sending it, for while offline.
     * @returns the message that would have been sent
     */
    public saveStateAndAttributes(
        state: any,
        attributes: Record<string, any> | undefined,
        available?: boolean,
    ): EntityMessage {
        this.#store(++this.#setCount, state, attributes, available);
        const payload = this.getEntityPayload(state, attributes);
        // The companion's version is unknown, so `available` stays
        if (available !== undefined) {
            payload.available = available;
        }
        return payload;
    }

    // Stored whether or not it is resent: Get reads it. A part that a later
    // Set has already stored is left alone.
    #store(
        setNumber: number,
        state: any,
        attributes: Record<string, any> | undefined,
        available?: boolean,
    ) {
        const lastPayload: LastPayloadData = {
            ...this.state.getLastPayload(),
        };
        const isNewer = (part: keyof LastPayloadData, value: unknown) => {
            if (
                value === undefined ||
                setNumber < (this.#storedFrom[part] ?? 0)
            ) {
                return false;
            }
            this.#storedFrom[part] = setNumber;
            return true;
        };
        if (isNewer('state', state)) {
            lastPayload.state = state;
        }
        if (isNewer('attributes', attributes)) {
            lastPayload.attributes = cloneDeep(attributes);
        }
        if (isNewer('available', available)) {
            lastPayload.available = available;
        }
        this.#storedCount++;
        this.state.setLastPayload(lastPayload);
    }

    // For a value stored too late for the discovery message to carry it
    async #resendStored() {
        if (!this.entityConfigNode.config.resend) {
            return;
        }
        // A Set on its way is newer than what's stored, so resending now would
        // overtake it with an older value
        while (this.#inFlight.size) {
            await Promise.allSettled(this.#inFlight);
        }
        // Unregistered meanwhile: the next registration sends the stored value
        if (!this.isRegistered || this.#resentCount === this.#storedCount) {
            return;
        }
        this.#resentCount = this.#storedCount;

        const { state, attributes, available } = {
            ...this.state.getLastPayload(),
        };
        try {
            await super.updateStateAndAttributes(state, attributes, available);
        } catch (err) {
            this.entityConfigNode.error(
                RED._('home-assistant.error.sending_saved_state', {
                    error: getErrorData(err).error.message,
                }),
            );
        }
    }
}
