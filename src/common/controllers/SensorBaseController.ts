import { cloneDeep } from 'lodash';
import { NodeMessage } from 'node-red';
import slugify from 'slugify';

import {
    InputOutputControllerOptions,
    InputProperties,
} from '../../common/controllers/InputOutputController';
import { DataSource, ParsedMessage } from '../../common/services/InputService';
import {
    COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
    TypedInputTypes,
} from '../../const';
import { RED } from '../../globals';
import {
    assertCompanionSupportsAvailable,
    companionSupportsSensorEntityAvailable,
    isDefaultAvailableConfig,
    resolveAvailable,
} from '../../helpers/entityAvailable';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { BaseNode } from '../../types/nodes';
import BaseError from '../errors/BaseError';
import HomeAssistantError, {
    isHomeAssistantApiError,
} from '../errors/HomeAssistantError';
import InputError from '../errors/InputError';
import { EntityMessage } from '../integration/EntityIntegration';
import SensorEntityIntegration from '../integration/SensorEntityIntegration';
import { ValueEntityNodeProperties } from '../valueEntity/types';
import ValueEntityController from '../valueEntity/ValueEntityController';

interface Attribute {
    property: string;
    value: any;
    valueType: TypedInputTypes;
}

export interface SensorBaseNodeProperties extends ValueEntityNodeProperties {
    state: string;
    stateType: string;
    available: string;
    availableType: string;
    attributes: Attribute[];
    resend: boolean;
    inputOverride: 'allow' | 'block' | 'merge';
}

export interface SensorBaseNode extends BaseNode {
    config: SensorBaseNodeProperties;
}

export interface SensorBaseControllerOptions<
    T extends SensorBaseNode,
    P extends SensorBaseNodeProperties,
> extends InputOutputControllerOptions<T, P> {
    homeAssistant: HomeAssistant;
}

interface Attribute {
    property: string;
    value: any;
    valueType: TypedInputTypes;
}

export default abstract class SensorBase<
    T extends SensorBaseNode,
    P extends SensorBaseNodeProperties,
> extends ValueEntityController<T, P> {
    declare protected readonly integration?: SensorEntityIntegration;
    protected readonly modeNotSupportedKey =
        'ha-sensor.error.mode_not_supported';

    constructor(params: SensorBaseControllerOptions<T, P>) {
        super(params);

        if (this.node.config.inputOverride === 'block') {
            this.inputService.disableInputOverrides();
        }
    }

    // Get reads Node-RED's own copy of the value, and Set saves to it while
    // offline
    protected get waitsForIntegration(): boolean {
        return false;
    }

    /** Disconnected, or the custom integration not loaded or installed */
    get #isOffline(): boolean {
        return (
            !this.integration?.isConnected ||
            !this.integration.isIntegrationLoaded
        );
    }

    protected async onSet({
        parsedMessage,
        message,
        send,
        done,
    }: InputProperties) {
        // The companion's version is unknown offline, so it isn't checked
        const versionKnown = !this.#isOffline;

        // Two gates (editor config vs msg override) — both reject on old companions.
        const usesCustomAvailable = !isDefaultAvailableConfig(
            this.node.config.available,
            this.node.config.availableType,
        );
        if (versionKnown && usesCustomAvailable) {
            assertCompanionSupportsAvailable(
                this.homeAssistant.integrationVersion,
                COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
            );
        }
        const availableOverridden =
            this.node.config.inputOverride !== 'block' &&
            (parsedMessage.available?.source === DataSource.Message ||
                parsedMessage.availableType?.source === DataSource.Message);
        if (versionKnown && availableOverridden) {
            assertCompanionSupportsAvailable(
                this.homeAssistant.integrationVersion,
                COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
            );
        }

        const availableOrMissing = await resolveAvailable(
            this.typedInputService,
            parsedMessage,
            message,
            this.node.config.inputOverride === 'block'
                ? this.node.config
                : undefined,
        );

        let state = parsedMessage.state.value;
        let stateType = parsedMessage.stateType.value;
        if (this.node.config.inputOverride === 'block') {
            state = this.node.config.state;
            stateType = this.node.config.stateType;
        } else if (parsedMessage.state.source === DataSource.Message) {
            // A sent value is used as is, whatever type is sent with it
            stateType = 'str';
        }

        state = await this.typedInputService.getValue(state, stateType, {
            message,
        });
        // JSON sends NaN and Infinity as null, which HA shows as unknown
        if (typeof state === 'number' && !Number.isFinite(state)) {
            throw new InputError(
                ['home-assistant.error.state_not_finite', { value: state }],
                'home-assistant.status.validation_error',
            );
        }

        const attributes = await this.#resolveAttributes(
            parsedMessage,
            message,
        );

        // Constants and resolved msg paths send; missing paths are omitted.
        // Old companions: omit default bool/true (V3). Custom config / overrides
        // already threw above.
        let available = availableOrMissing;
        if (
            versionKnown &&
            available !== undefined &&
            !companionSupportsSensorEntityAvailable(
                this.homeAssistant.integrationVersion,
            )
        ) {
            available = undefined;
        }

        if (
            state === undefined &&
            attributes === undefined &&
            available === undefined
        ) {
            this.status.set({
                fill: 'grey',
                shape: 'dot',
                text: '',
            });
            send(message);
            done();
            return;
        }

        // get previous value before updating
        const previousValue = this.lastValue().state;
        // Read again: the connection can have changed while resolving values
        const offline = this.#isOffline;
        const payload = await this.#saveOrSend(
            offline,
            state,
            attributes,
            available,
        );

        // Listen reports values: the whole stored one, so an attribute-only Set
        // still includes the state. Not an Available-only Set.
        if (state !== undefined || attributes !== undefined) {
            // This Set's own parts: a later one may have been stored by now
            const stored = this.lastValue();
            this.emitValueChange(
                state !== undefined ? state : stored.state,
                previousValue,
                attributes !== undefined
                    ? cloneDeep(attributes)
                    : stored.attributes,
            );
        }

        if (offline) {
            this.status.setWaiting('home-assistant.status.saved_not_sent');
        } else if (available === false) {
            this.status.setUnavailable();
        } else if (state !== undefined) {
            this.status.setSuccess(state);
        } else {
            this.status.setSuccess();
        }
        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                data: payload,
            },
        );
        send(message);
        done();
    }

    /** Send the value to Home Assistant, or only save it while offline */
    async #saveOrSend(
        offline: boolean,
        state: any,
        attributes: Record<string, any> | undefined,
        available: boolean | undefined,
    ): Promise<EntityMessage | undefined> {
        if (offline) {
            return this.integration?.saveStateAndAttributes(
                state,
                attributes,
                available,
            );
        }

        try {
            return await this.integration?.updateStateAndAttributes(
                state,
                attributes,
                available,
            );
        } catch (err) {
            if (isHomeAssistantApiError(err)) {
                throw new HomeAssistantError(
                    err,
                    'home-assistant.status.error',
                );
            }

            if (err instanceof Error) {
                throw err;
            }
            throw new Error(
                RED._('home-assistant.error.updating_entity_failed', {
                    error: JSON.stringify(err),
                }),
            );
        }
    }

    /**
     * Resolve attributes from config/message.
     * @returns a non-empty object to send, or `undefined` to omit attributes.
     */
    async #resolveAttributes(
        parsedMessage: ParsedMessage,
        message: NodeMessage,
    ): Promise<Record<string, any> | undefined> {
        const attributeRows = this.#getAttributes(parsedMessage);
        if (!attributeRows.length) {
            return undefined;
        }

        let attr: Record<string, any> = {};
        try {
            attr = await attributeRows.reduce(
                async (acc, cur) => {
                    const attrs = await acc;
                    const property = slugify(cur.property, {
                        replacement: '_',
                        remove: /[^A-Za-z0-9-_~ ]/,
                        lower: true,
                    });
                    if (!property) {
                        return attrs;
                    }

                    attrs[property] = await this.typedInputService.getValue(
                        cur.value,
                        cur.valueType,
                        { message },
                    );
                    return attrs;
                },
                Promise.resolve({}) as Promise<Record<string, any>>,
            );
        } catch (e) {
            if (e instanceof BaseError) {
                throw e;
            }
            throw new InputError([
                'home-assistant.error.attribute',
                { error: String(e) },
            ]);
        }

        return Object.keys(attr).length ? attr : undefined;
    }

    #getAttributes(parsedMessage: ParsedMessage): Attribute[] {
        let attributes: Attribute[] = [];
        if (
            parsedMessage.attributes?.source !== 'message' ||
            this.node.config.inputOverride === 'block'
        ) {
            attributes = this.node.config.attributes ?? [];
        } else {
            const value = parsedMessage.attributes.value;
            if (value === undefined || value === null) {
                return this.node.config.inputOverride === 'merge'
                    ? [...(this.node.config.attributes ?? [])]
                    : [];
            }
            if (this.node.config.inputOverride === 'merge') {
                const keys = Object.keys(value).map((e) => e.toLowerCase());
                this.node.config.attributes.forEach((ele) => {
                    if (!keys.includes(ele.property.toLowerCase())) {
                        attributes.push(ele);
                    }
                });
            }
            for (const [prop, val] of Object.entries(value)) {
                attributes.push({
                    property: prop,
                    value: val,
                    valueType: TypedInputTypes.String,
                });
            }
        }
        return attributes;
    }
}
