import { cloneDeep } from 'lodash';

import { companionSupportsSensorEntityAvailable } from '../../helpers/entityAvailable';
import { LastPayloadData } from '../services/StorageService';
import State from '../State';
import EntityIntegration, { EntityMessage } from './EntityIntegration';

/** Sensor and binary_sensor: Node-RED holds the state, and can resend it */
export default class SensorEntityIntegration extends EntityIntegration {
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
                if (!this.companionSupportsAvailable()) {
                    delete data.available;
                }
            }
        }

        return data;
    }

    protected companionSupportsAvailable(): boolean {
        return companionSupportsSensorEntityAvailable(
            this.homeAssistant.integrationVersion,
        );
    }

    public async updateStateAndAttributes(
        state: any,
        attributes: Record<string, any> | undefined,
        available?: boolean,
    ) {
        // Store only what Home Assistant accepted
        const payload = await super.updateStateAndAttributes(
            state,
            attributes,
            available,
        );
        // Stored whether or not it is resent: Get reads it
        const lastPayload: LastPayloadData = {
            ...this.state.getLastPayload(),
        };
        if (state !== undefined) {
            lastPayload.state = state;
        }
        if (attributes !== undefined) {
            lastPayload.attributes = cloneDeep(attributes);
        }
        if (available !== undefined) {
            lastPayload.available = available;
        }
        this.state.setLastPayload(lastPayload);

        return payload;
    }
}
