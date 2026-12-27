import { evaluateConditions } from '../../common/conditions/evaluateConditions';
import { forApplies } from '../../common/conditions/forApplies';
import InputOutputController, {
    InputOutputControllerOptions,
    InputProperties,
} from '../../common/controllers/InputOutputController';
import InputError from '../../common/errors/InputError';
import { Provides } from '../../common/services/TypedInputService';
import { entityLookup, renderTemplate } from '../../helpers/mustache';
import { getTimeInMilliseconds } from '../../helpers/utils';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { NodeMessage } from '../../types/nodes';
import { CurrentStateNode, CurrentStateNodeProperties } from '.';

interface CurrentStateControllerConstructor extends InputOutputControllerOptions<
    CurrentStateNode,
    CurrentStateNodeProperties
> {
    haBooleans: string[];
    homeAssistant: HomeAssistant;
}

export default class CurrentStateController extends InputOutputController<
    CurrentStateNode,
    CurrentStateNodeProperties,
    Provides<'entity' | 'triggerId'>
> {
    #haBooleans: string[];
    #homeAssistant: HomeAssistant;

    constructor(params: CurrentStateControllerConstructor) {
        super(params);
        this.#haBooleans = params.haBooleans;
        this.#homeAssistant = params.homeAssistant;
    }

    protected async onInput({
        message,
        parsedMessage,
        send,
        done,
    }: InputProperties) {
        const entityId = renderTemplate(
            parsedMessage.entityId.value,
            message,
            this.node.context(),
            entityLookup(this.#homeAssistant.websocket),
        );

        const state = this.#homeAssistant.websocket.getState(entityId);
        if (!state) {
            throw new InputError(
                [
                    'home-assistant.error.entity_not_in_cache',
                    { entity_id: entityId },
                ],
                'home-assistant.status.not_found',
            );
        }

        const entity = state;
        let passed = await evaluateConditions(this.node.config.conditions, {
            node: this.node,
            entity,
            message,
            getState: (id) => this.#homeAssistant.websocket.getState(id),
            haBooleans: this.#haBooleans,
            jsonataService: this.jsonataService,
            typedInputService: this.typedInputService,
        });

        if (passed && forApplies(this.node.config.conditions)) {
            const forDurationMs = await this.#getForDurationMs(message);
            if (forDurationMs > 0) {
                passed =
                    Date.now() - new Date(entity.last_changed).getTime() >
                    forDurationMs;
            }
        }

        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                entity,
                triggerId: entityId,
            },
        );

        if (!passed) {
            this.status.setFailed(entity.state.toString());
            send([null, message]);
            done();
            return;
        }

        this.status.setSuccess(entity.state.toString());
        send([message, null]);
        done();
    }

    async #getForDurationMs(message: NodeMessage) {
        if (this.node.config.for === '') return 0;
        const value = await this.typedInputService.getValue(
            this.node.config.for,
            this.node.config.forType,
            { message },
        );

        if (isNaN(value) || value < 0) {
            throw new InputError(
                ['home-assistant.error.invalid_for_value', { value }],
                'home-assistant.status.error',
            );
        }

        return getTimeInMilliseconds(value, this.node.config.forUnits);
    }
}
