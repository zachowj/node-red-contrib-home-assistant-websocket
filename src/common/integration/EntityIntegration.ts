import { EntityType } from '../../const';
import { RED } from '../../globals';
import { debugToClient } from '../../helpers/node';
import { DeviceConfigNode } from '../../nodes/device-config/index';
import { EntityConfigNode } from '../../nodes/entity-config/index';
import { BaseNode, NodeDone } from '../../types/nodes';
import { isHomeAssistantApiError } from '../errors/HomeAssistantError';
import { NodeEvent } from '../events/Events';
import State from '../State';
import {
    createHaConfig,
    DEFAULT_NUMBER_CONFIG,
    getRuntimeValues,
    removeEmptySettings,
} from './helpers';
import Integration, {
    IntegrationConstructor,
    MessageBase,
    MessageType,
    Registered,
} from './Integration';

export interface DeviceInfo {
    id: string;
    hw_version?: string;
    name: string;
    manufacturer?: string;
    model?: string;
    sw_version?: string;
}

/** Where an integration with the `values` feature reads an entity's values */
export interface EntityValues {
    state?: any;
    attributes?: Record<string, any>;
}

export interface DiscoveryMessage extends MessageBase {
    type: MessageType.Discovery;
    config?: Record<string, any>;
    component: EntityType;
    remove?: boolean;
    state?: any;
    attributes?: Record<string, any>;
    available?: boolean;
    // The companion's version for `state` (input entities)
    version?: number;
    device_info?: DeviceInfo;
}

export interface EntityMessage extends MessageBase {
    type: MessageType.Entity;
    state?: any;
    attributes?: Record<string, any>;
    available?: boolean;
}

/** A message as sent to an integration with the `values` feature */
export type ValuesMessage<T> = Omit<T, 'state' | 'attributes'> & {
    values: EntityValues;
};

export interface EntityIntegrationConstructor extends IntegrationConstructor {
    deviceConfigNode?: DeviceConfigNode;
    entityConfigNode: EntityConfigNode;
}

export default class EntityIntegration extends Integration {
    protected readonly deviceConfigNode?: DeviceConfigNode;
    protected readonly entityConfigNode: EntityConfigNode;
    #entityRefHeld = false;

    constructor(props: EntityIntegrationConstructor) {
        super(props);
        this.deviceConfigNode = props.deviceConfigNode;
        this.entityConfigNode = props.entityConfigNode;
    }

    async init() {
        this.entityConfigNode.on(
            NodeEvent.Close,
            this.onEntityConfigNodeClose.bind(this),
        );
        this.deviceConfigNode?.on(
            NodeEvent.Close,
            this.onDeviceConfigNodeClose.bind(this),
        );
        super.init();
    }

    #acquireEntityRef(): void {
        if (!this.#entityRefHeld) {
            this.homeAssistant.acquireEntityRef();
            this.#entityRefHeld = true;
        }
    }

    protected releaseEntityRef(): void {
        if (!this.#entityRefHeld) {
            return;
        }
        this.homeAssistant.releaseEntityRef();
        this.#entityRefHeld = false;
    }

    protected async onEntityConfigNodeClose(removed: boolean, done: NodeDone) {
        try {
            if (removed && this.#isInHomeAssistant) {
                await this.unregister();
            }
        } catch (err) {
            done(err as Error);
            return;
        } finally {
            this.releaseEntityRef();
            this.forgetRegistration();
        }
        done();
    }

    protected async onDeviceConfigNodeClose(removed: boolean, done: NodeDone) {
        if (removed && this.#isInHomeAssistant) {
            // Errors are logged by #removeDevice
            await this.#removeDevice();
        }
        done();
    }

    // Home Assistant applies a remove after a create still waiting for a reply
    get #isInHomeAssistant(): boolean {
        return (
            (this.registered || this.isRegistering) && this.isIntegrationLoaded
        );
    }

    protected getDeviceInfo(): DeviceInfo | undefined {
        if (!this.deviceConfigNode) {
            return undefined;
        }

        const config = this.deviceConfigNode.config;

        return {
            id: config.id,
            hw_version: config.hwVersion,
            name: config.name,
            manufacturer: config.manufacturer,
            model: config.model,
            sw_version: config.swVersion,
        };
    }

    /** The stored state, attributes and availability to send at discovery */
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    protected getStateData(state?: State): Partial<EntityMessage> {
        return {};
    }

    protected getDiscoveryPayload({
        config,
        remove,
        state,
    }: {
        config?: Record<string, any>;
        remove?: boolean;
        state?: State;
    }): DiscoveryMessage {
        const deviceInfo = this.getDeviceInfo();

        const message: DiscoveryMessage = {
            ...this.getStateData(state),
            type: MessageType.Discovery,
            server_id: this.entityConfigNode.config.server,
            node_id: this.entityConfigNode.id,
            config,
            component: this.entityConfigNode.config.entityType,
            remove,
            device_info: deviceInfo,
        };

        return message;
    }

    protected getEntityPayload(
        state?: any,
        attributes?: Record<string, any>,
        available?: boolean,
    ): EntityMessage {
        const message: EntityMessage = {
            type: MessageType.Entity,
            server_id: this.entityConfigNode.config.server,
            node_id: this.entityConfigNode.id,
        };
        if (state !== undefined) {
            message.state = state;
        }
        if (attributes !== undefined) {
            message.attributes = attributes;
        }
        if (available !== undefined) {
            message.available = available;
        }
        return message;
    }

    /**
     * The message as the integration reads it: with the `values` feature, the
     * state and attributes are only inside `values`
     */
    protected toWire<T extends DiscoveryMessage | EntityMessage>(
        message: T,
    ): T | ValuesMessage<T> {
        const { state, attributes, ...rest } = message;
        if (
            !this.homeAssistant.integrationFeatures.includes('values') ||
            (state === undefined && attributes === undefined)
        ) {
            return message;
        }
        return { ...rest, values: { state, attributes } };
    }

    /** Send an entity message in the shape the integration reads */
    protected sendEntity(message: EntityMessage) {
        return this.homeAssistant.websocket.send(this.toWire(message));
    }

    protected get logNode(): BaseNode {
        return this.entityConfigNode;
    }

    protected async sendRegistration(): Promise<Registered> {
        const config = this.getRegistrationHaConfig();

        const payload = this.getDiscoveryPayload({
            config,
            state: this.state,
        });

        this.debugToClient('register', payload);

        this.entityConfigNode.debug(
            `Registering ${this.entityConfigNode.config.entityType} with HA`,
        );
        await this.sendDiscovery(payload, (discovery) =>
            this.homeAssistant.websocket.send(discovery),
        );

        return { onRegistered: () => this.onRegistered(config) };
    }

    protected onRegistered(haConfig: Record<string, any>): void {
        this.resetHaConfigInContext(haConfig);
        this.#acquireEntityRef();
    }

    /**
     * Send a discovery payload. If Home Assistant rejects the stored state it
     * carries, drop that state and retry once without it. There's no retry once closed.
     */
    protected async sendDiscovery<T>(
        payload: DiscoveryMessage,
        send: (
            payload: DiscoveryMessage | ValuesMessage<DiscoveryMessage>,
        ) => Promise<T>,
    ): Promise<T> {
        const sendWire = (message: DiscoveryMessage) =>
            send(this.toWire(message));
        try {
            return await sendWire(payload);
        } catch (err) {
            if (
                this.state.isClosed() ||
                payload.state === undefined ||
                !isHomeAssistantApiError(err) ||
                err.code !== 'invalid_format'
            ) {
                throw err;
            }
            this.entityConfigNode.warn(
                RED._('home-assistant.error.rejected_saved_state', {
                    error: err.message,
                }),
            );
            await this.forgetRejectedState(payload.state);
            // Sending after a close would recreate a deleted entity
            if (this.state.isClosed()) throw err;
            const withoutState = { ...payload };
            delete withoutState.state;
            delete withoutState.version;
            return sendWire(withoutState);
        }
    }

    /** Drop a stored state that Home Assistant rejected */
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    protected async forgetRejectedState(rejected: unknown) {
        const lastPayload = { ...this.state.getLastPayload() };
        delete lastPayload.state;
        delete lastPayload.version;
        await this.state.setLastPayload(lastPayload);
    }

    public async updateStateAndAttributes(
        state: any,
        attributes: Record<string, any> | undefined,
        available?: boolean,
    ) {
        const payload = this.getEntityPayload(state, attributes, available);
        await this.sendEntity(payload);

        this.debugToClient('update state', payload);

        return payload;
    }

    protected async unregister() {
        this.entityConfigNode.debug(
            `Unregistering ${this.entityConfigNode.config.entityType} node from HA`,
        );

        const payload = this.entityConfigNode.integration.getDiscoveryPayload({
            remove: true,
        });

        this.debugToClient('unregister', payload);

        try {
            await this.homeAssistant?.websocket.send(payload);
        } catch (err) {
            this.entityConfigNode.error(
                RED._('home-assistant.error.unregistering_entity', {
                    error: String(err),
                }),
            );
        }
    }

    async #removeDevice() {
        // Only called when a device config node closes
        const device = this.deviceConfigNode!;

        device.debug(
            `Removing device from Home Assistant: ${device.config.name}`,
        );

        try {
            await this.homeAssistant?.websocket.send({
                type: MessageType.RemoveDevice,
                node_id: device.id,
            });
        } catch (err) {
            device.error(
                RED._('home-assistant.error.removing_device', {
                    error: String(err),
                }),
            );
        }
    }

    protected debugToClient(topic: string, message: any) {
        debugToClient(this.entityConfigNode, message, topic);
    }

    public getEntityConfigNode(): EntityConfigNode {
        return this.entityConfigNode;
    }

    /**
     * This method retrieves the value of a specific key from the Home Assistant configuration for the entity.
     * If the key does not exist in the configuration, it returns undefined.
     *
     * @param key - The key for which to retrieve the value.
     * @returns The value of the key from the Home Assistant configuration, or undefined if the key does not exist.
     */
    public getEntityHomeAssistantConfigValue(
        key: string,
    ): string | number | string[] | undefined {
        return this.getCurrentHaConfig()[key];
    }

    /** The configuration from the context, or the editor's if there is none */
    public getCurrentHaConfig(): Record<string, any> {
        return (
            this.getHaConfigFromContext() ??
            createHaConfig(this.entityConfigNode.config.haConfig)
        );
    }

    /**
     * The configuration to register the entity with: the editor's, with any
     * runtime changes on top. Home Assistant replaces the entity's settings at
     * registration, so runtime changes have to be sent again.
     */
    protected getRegistrationHaConfig(): Record<string, any> {
        return {
            ...createHaConfig(this.entityConfigNode.config.haConfig),
            ...this.getRuntimeHaConfig(),
        };
    }

    /** The settings changed by update-config nodes */
    public getRuntimeHaConfig(): Record<string, any> {
        return getRuntimeValues(this.state.getRuntimeConfig());
    }

    /**
     * Save settings that were changed at runtime, to the context and for the
     * next registration.
     *
     * Undefined and empty values are not saved, as Home Assistant ignores them
     * in an update but would apply them at registration.
     *
     * @param haConfig - The settings that were sent to Home Assistant.
     */
    public async saveRuntimeHaConfig(haConfig: Record<string, any>) {
        const changes = removeEmptySettings(haConfig);
        if (!Object.keys(changes).length) return;

        this.resetHaConfigInContext({
            ...this.getHaConfigFromContext(),
            ...changes,
        });
        const editorConfig = createHaConfig(
            this.entityConfigNode.config.haConfig,
        );
        await this.state.setRuntimeConfig({
            ...this.state.getRuntimeConfig(),
            ...Object.fromEntries(
                Object.entries(changes).map(([key, value]) => [
                    key,
                    { value, editorValue: editorConfig[key] },
                ]),
            ),
        });
    }

    /**
     * The update that takes the settings changed at runtime back to the
     * editor's. One that's blank there is Home Assistant's default, or null if
     * it has none.
     */
    public getResetHaConfig(): Record<string, any> {
        const defaults = {
            ...DEFAULT_NUMBER_CONFIG,
            ...createHaConfig(this.entityConfigNode.config.haConfig),
        };
        return Object.fromEntries(
            Object.keys(this.getRuntimeHaConfig()).map((key) => [
                key,
                defaults[key] ?? null,
            ]),
        );
    }

    /** Forget the settings changed at runtime */
    public async clearRuntimeHaConfig() {
        this.resetHaConfigInContext(
            createHaConfig(this.entityConfigNode.config.haConfig),
        );
        await this.state.setRuntimeConfig(undefined);
    }

    /**
     * Replace the configuration in the context with the one the entity was
     * registered with.
     *
     * `object_id` is not saved: it is only used when the entity is first created.
     */
    protected resetHaConfigInContext(haConfig: Record<string, any>) {
        const savedHaConfig = { ...haConfig };
        delete savedHaConfig.object_id;
        this.entityConfigNode.context().set('haConfig', savedHaConfig);
    }

    /**
     * This method retrieves the Home Assistant (HA) configuration from the context.
     * If the HA configuration does not exist in the context, it returns undefined.
     *
     * @returns The HA configuration from the context, or undefined if it does not exist.
     */
    public getHaConfigFromContext(): Record<string, any> | undefined {
        return this.entityConfigNode.context().get('haConfig') as
            Record<string, any> | undefined;
    }
}
