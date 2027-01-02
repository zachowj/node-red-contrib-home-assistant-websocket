import { shuffle } from 'lodash';

import { evaluateConditionsMaybeAsync } from '../../common/conditions/evaluateConditions';
import { parseConditions } from '../../common/conditions/parseConditions';
import { ConditionGroup } from '../../common/conditions/types';
import InputOutputController, {
    InputOutputControllerOptions,
    InputProperties,
} from '../../common/controllers/InputOutputController';
import SendSplitMixin from '../../common/controllers/SendSplitMixin';
import { DataSource, ParsedMessage } from '../../common/services/InputService';
import upgradeNotices from '../../common/services/UpgradeNotices';
import { RED } from '../../globals';
import { isPromise } from '../../helpers/maybeAsync';
import { rulesToConditions } from '../../helpers/migrate';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { DeepReadonly, HassEntity } from '../../types/home-assistant';
import { i18nKeyandParams } from '../../types/i18n';
import { NodeMessage } from '../../types/nodes';
import { GetEntitiesNode, GetEntitiesNodeProperties } from '.';
import { OutputType } from './const';

interface GetEntitiesControllerConstructor extends InputOutputControllerOptions<
    GetEntitiesNode,
    GetEntitiesNodeProperties
> {
    haBooleans: string[];
    homeAssistant: HomeAssistant;
}

const SendSplitController = SendSplitMixin(
    InputOutputController<GetEntitiesNode, GetEntitiesNodeProperties>,
);
export default class GetEntitiesController extends SendSplitController {
    #haBooleans: string[];
    #homeAssistant: HomeAssistant;
    #warnedRules = false;

    constructor(params: GetEntitiesControllerConstructor) {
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
        let noPayload = false;

        const entities = await this.#find(parsedMessage, message);

        let statusText: i18nKeyandParams = [
            'ha-get-entities.status.number_of_results',
            { count: entities.length },
        ];
        let payload:
            number | DeepReadonly<HassEntity> | DeepReadonly<HassEntity>[] = [];

        switch (parsedMessage.outputType.value) {
            case OutputType.Count:
                payload = entities.length;
                break;
            case OutputType.Split:
                if (entities.length === 0) {
                    noPayload = true;
                    break;
                }

                this.status.setSuccess(statusText);
                this.sendSplit(message, entities, send);
                done();
                return;
            case OutputType.Random: {
                if (entities.length === 0) {
                    noPayload = true;
                    break;
                }
                const maxReturned =
                    Number(parsedMessage.outputResultsCount.value) || 1;
                const max =
                    entities.length <= maxReturned
                        ? entities.length
                        : maxReturned;
                const shuffledEntities = shuffle(entities);
                payload = shuffledEntities.slice(0, max);
                if (maxReturned === 1) {
                    payload = payload[0];
                    statusText = [
                        'ha-get-entities.status.number_of_random_results',
                        { count: 1 },
                    ];
                } else {
                    statusText = [
                        'ha-get-entities.status.number_of_random_results',
                        { count: Array.isArray(payload) ? payload.length : 0 },
                    ];
                }

                break;
            }
            case OutputType.Array:
            default:
                if (
                    entities.length === 0 &&
                    !parsedMessage.outputEmptyResults.value
                ) {
                    noPayload = true;
                }

                payload = entities;
                break;
        }

        if (noPayload) {
            this.status.setFailed('home-assistant.status.no_results');
            done();
            return;
        }

        this.status.setSuccess(statusText);

        this.contextService.set(
            // Websocket data is readonly, the user gets their own copy
            structuredClone(payload),
            parsedMessage.outputLocationType.value,
            parsedMessage.outputLocation.value,
            message,
        );

        send(message);
        done();
    }

    #find(
        { conditions, rules }: ParsedMessage,
        message: NodeMessage,
    ): Promise<DeepReadonly<HassEntity>[]> {
        // `msg.payload.conditions` wins over any rules
        if (conditions.value !== undefined) {
            return this.#findByConditions(
                parseConditions(
                    conditions.value,
                    (expression) =>
                        RED.util.prepareJSONataExpression(
                            expression,
                            this.node,
                        ),
                    { forGetEntities: true },
                ),
                message,
            );
        }

        // TODO: Remove in version 2.0
        if (rules.source === DataSource.Message) {
            this.#reportOldRules();
            return this.#findByConditions(
                rulesToConditions(rules.value),
                message,
            );
        }

        return this.#findByConditions(this.node.config.conditions, message);
    }

    // TODO: Remove in version 2.0
    #reportOldRules() {
        upgradeNotices.recordInput(this.node, 'input-get-entities-rules');
        if (this.#warnedRules) return;
        this.#warnedRules = true;
        this.node.warn(RED._('ha-get-entities.warning.rules_deprecated'));
    }

    async #findByConditions(
        conditions: ConditionGroup,
        message: NodeMessage,
    ): Promise<DeepReadonly<HassEntity>[]> {
        const filteredEntities: DeepReadonly<HassEntity>[] = [];
        const jsonataService = this.jsonataService.forMessage();
        const typedInputService =
            this.typedInputService.forMessage(jsonataService);

        for (const entityState of Object.values(
            this.#homeAssistant.websocket.getStates(),
        )) {
            const result = evaluateConditionsMaybeAsync(conditions, {
                node: this.node,
                entity: entityState,
                message,
                getState: (entityId) =>
                    this.#homeAssistant.websocket.getState(entityId),
                haBooleans: this.#haBooleans,
                jsonataService,
                typedInputService,
                registry: this.#homeAssistant.websocket,
                shortCircuit: true,
            });
            // Only wait for a condition that is asynchronous
            if (isPromise(result) ? await result : result) {
                filteredEntities.push(entityState);
            }
        }

        return filteredEntities;
    }
}
