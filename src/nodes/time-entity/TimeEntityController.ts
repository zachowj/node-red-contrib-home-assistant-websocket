import {
    resolveInputEntityAvailable,
    sendAvailableOnly,
} from '../../common/controllers/inputEntityAvailable';
import InputOutputController, {
    InputOutputControllerOptions,
    InputProperties,
} from '../../common/controllers/InputOutputController';
import InputError from '../../common/errors/InputError';
import NoConnectionError from '../../common/errors/NoConnectionError';
import InputEntityIntegration from '../../common/integration/InputEntityIntegration';
import { IntegrationEvent } from '../../common/integration/Integration';
import { Provides } from '../../common/services/TypedInputService';
import { ValueIntegrationMode } from '../../const';
import { EntityConfigNode } from '../entity-config';
import { TimeEntityNode, TimeEntityNodeProperties } from '.';

type TimeEntityControllerConstructor = InputOutputControllerOptions<
    TimeEntityNode,
    TimeEntityNodeProperties
>;

export default class TimeEntityController extends InputOutputController<
    TimeEntityNode,
    TimeEntityNodeProperties,
    Provides<'value' | 'previousValue'>
> {
    protected integration?: InputEntityIntegration;
    #entityConfigNode?: EntityConfigNode;

    constructor(props: TimeEntityControllerConstructor) {
        super(props);
        this.#entityConfigNode = this.integration?.getEntityConfigNode();
    }

    // Handles input messages when the node is in "get" mode
    async #onInputModeGet({ done, message, send }: InputProperties) {
        const value = this.#entityConfigNode?.state?.getLastPayload()
            ?.state as string;
        // inject value so colons are not removed
        this.status.setSuccess(['__value__', { value }]);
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

    // Handles input messages when the node is in "set" mode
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

        let value = await this.typedInputService.getValue(
            parsedMessage.value.value,
            parsedMessage.valueType.value,
            {
                message,
            },
        );

        if (value === undefined) {
            await sendAvailableOnly(this.integration, this.status, available);
            send(message);
            done();
            return;
        }

        if (this.#isValidValue(value) === false) {
            throw new InputError(
                'ha-time-entity.error.invalid_format',
                'home-assistant.status.error',
            );
        }

        value = this.#getFormattedValue(value);

        // get previous value before updating
        const previousValue = this.#entityConfigNode?.state?.getLastPayload()
            ?.state as string | undefined;
        await this.integration?.updateValue(value, available);

        // send value change to all time nodes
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
        // inject value so colons are not removed
        if (available === false) {
            this.status.setUnavailable();
        } else {
            this.status.setSuccess(['__value__', { value }]);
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
                'ha-text.error.mode_not_supported',
                'home-assistant.status.error',
            );
        }
    }

    /**
     * Checks if the given time string is in the format "HH:mm:ss" or "HH:mm".
     * @param text The time string to check.
     * @returns True if the time string is in the correct format, false otherwise.
     */
    #isValidValue(text: string): boolean {
        const pattern = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/;
        const regex = new RegExp(pattern);
        return regex.test(text);

        return true;
    }

    /**
     * Formats the given time string to the format "HH:mm:ss".
     * If the seconds are not provided, it defaults to "00".
     * @param text The time string to format.
     * @returns The formatted time string.
     */
    #getFormattedValue(text: string): string {
        const [hours, minutes, seconds] = text.split(':');

        return `${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}:${
            seconds?.padStart(2, '0') ?? '00'
        }`;
    }
}
