import { ValueIntegrationMode } from '../../const';
import { EntityConfigNode } from '../../nodes/entity-config';
import {
    resolveInputEntityAvailable,
    sendAvailableOnly,
} from '../controllers/inputEntityAvailable';
import InputOutputController, {
    InputOutputControllerOptions,
    InputProperties,
} from '../controllers/InputOutputController';
import InputError from '../errors/InputError';
import NoConnectionError from '../errors/NoConnectionError';
import { IntegrationEvent } from '../integration/Integration';
import { Provides } from '../services/TypedInputService';
import {
    EntityValue,
    ValueEntityNode,
    ValueEntityNodeProperties,
    ValueIntegration,
    ValueRule,
} from './ValueRule';

export type ValueEntityControllerOptions = InputOutputControllerOptions<
    ValueEntityNode,
    ValueEntityNodeProperties
> & { rule: ValueRule };

/** Get and Set modes of a value entity node. */
export default class ValueEntityController extends InputOutputController<
    ValueEntityNode,
    ValueEntityNodeProperties,
    Provides<'value' | 'previousValue'>
> {
    declare protected readonly integration?: ValueIntegration;
    #entityConfigNode?: EntityConfigNode;
    readonly #rule: ValueRule;

    constructor({ rule, ...props }: ValueEntityControllerOptions) {
        super(props);
        this.#rule = rule;
        this.#entityConfigNode = this.integration?.getEntityConfigNode();
    }

    /** The value last sent to, or received from, Home Assistant */
    #lastValue(): EntityValue | undefined {
        return this.#entityConfigNode?.state?.getLastPayload()?.state as
            EntityValue | undefined;
    }

    async #onInputModeGet({ done, message, send }: InputProperties) {
        const value = this.#lastValue();

        this.status.setSuccess(value === undefined ? undefined : String(value));
        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                value,
                previousValue: undefined,
            },
        );

        send(message);
        done();
    }

    async #onInputModeSet({
        done,
        message,
        parsedMessage,
        send,
    }: InputProperties) {
        if (!this.integration?.isConnected) {
            throw new NoConnectionError();
        }
        if (!(await this.integration?.waitForIntegration())) {
            throw new InputError(
                'home-assistant.error.integration_not_loaded',
                'home-assistant.status.error',
            );
        }

        const available = await resolveInputEntityAvailable({
            companionVersion: this.homeAssistant.integrationVersion,
            config: this.node.config,
            message,
            parsedMessage,
            typedInputService: this.typedInputService,
        });

        const input = await this.typedInputService.getValue(
            parsedMessage.value.value,
            parsedMessage.valueType.value,
            {
                message,
            },
        );

        if (input === undefined) {
            await sendAvailableOnly(this.integration, this.status, available);
            send(message);
            done();
            return;
        }

        const value: EntityValue = this.#rule.normalize(
            input,
            this.integration,
        );
        // get previous value before updating
        const previousValue = this.#lastValue();
        await this.integration?.updateValue(value, available);

        // send value change to all nodes of this entity
        this.#entityConfigNode?.emit(
            IntegrationEvent.ValueChange,
            value,
            previousValue,
        );

        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                value,
                previousValue,
            },
        );
        if (available === false) {
            this.status.setUnavailable();
        } else {
            this.status.setSuccess(String(value));
        }
        send(message);
        done();
    }

    protected async onInput({
        done,
        message,
        parsedMessage,
        send,
    }: InputProperties) {
        if (this.node.config.mode === ValueIntegrationMode.Get) {
            await this.#onInputModeGet({ done, message, parsedMessage, send });
        } else if (this.node.config.mode === ValueIntegrationMode.Set) {
            await this.#onInputModeSet({ done, message, parsedMessage, send });
        } else {
            throw new InputError(
                this.#rule.modeNotSupportedKey,
                'home-assistant.status.error',
            );
        }
    }
}
