import { companionSupportsSensorEntityAvailable } from '../../helpers/entityAvailable';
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
        // Resend only what Home Assistant accepted
        const payload = await super.updateStateAndAttributes(
            state,
            attributes,
            available,
        );
        if (this.entityConfigNode.config.resend) {
            const previous = this.state.getLastPayload() ?? {};
            const lastPayload: {
                state?: any;
                attributes?: Record<string, any>;
                available?: boolean;
            } = { ...previous };
            if (state !== undefined) {
                lastPayload.state = state;
            }
            if (attributes !== undefined) {
                lastPayload.attributes = attributes;
            }
            if (available !== undefined) {
                lastPayload.available = available;
            }
            this.state.setLastPayload(lastPayload);
        }

        return payload;
    }
}
