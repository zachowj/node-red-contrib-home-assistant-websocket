import {
    resolveInputEntityAvailable,
    sendAvailableOnly,
} from '../controllers/inputEntityAvailable';
import { InputProperties } from '../controllers/InputOutputController';
import InputError from '../errors/InputError';
import NoConnectionError from '../errors/NoConnectionError';
import ValueEntityController, {
    ValueEntityControllerOptions,
} from './ValueEntityController';
import {
    ValueEntityNode,
    ValueEntityNodeProperties,
    ValueIntegration,
    ValueRule,
} from './ValueRule';

export type RuleValueControllerOptions = ValueEntityControllerOptions<
    ValueEntityNode,
    ValueEntityNodeProperties
> & { rule: ValueRule };

/** The Set of number, select, text and time: a single value, checked by a rule */
export default class RuleValueController extends ValueEntityController<
    ValueEntityNode,
    ValueEntityNodeProperties
> {
    declare protected readonly integration?: ValueIntegration;
    readonly #rule: ValueRule;

    constructor({ rule, ...props }: RuleValueControllerOptions) {
        super(props);
        this.#rule = rule;
    }

    protected get modeNotSupportedKey(): string {
        return this.#rule.modeNotSupportedKey;
    }

    protected async onSet({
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

        const value = this.#rule.normalize(input, this.integration);
        // get previous value before updating
        const previousValue = this.lastValue().state;
        await this.integration?.updateValue(value, available);

        this.emitValueChange(value, previousValue);

        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                value,
                previousValue,
                attributes: undefined,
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
}
