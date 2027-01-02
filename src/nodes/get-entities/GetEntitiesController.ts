import { shuffle } from 'lodash';
import selectn from 'selectn';

import { testConditions } from '../../common/conditions/evaluateConditions';
import { parseConditions } from '../../common/conditions/parseConditions';
import { simpleComparison } from '../../common/conditions/simpleComparison';
import { asText } from '../../common/conditions/testRegistryCondition';
import { ConditionGroup } from '../../common/conditions/types';
import { PropertySelectorType } from '../../common/const';
import InputOutputController, {
    InputOutputControllerOptions,
    InputProperties,
} from '../../common/controllers/InputOutputController';
import SendSplitMixin from '../../common/controllers/SendSplitMixin';
import { DataSource, ParsedMessage } from '../../common/services/InputService';
import JSONataService from '../../common/services/JSONataService';
import TypedInputService from '../../common/services/TypedInputService';
import upgradeNotices from '../../common/services/UpgradeNotices';
import { ComparatorType, TypedInputTypes } from '../../const';
import { RED } from '../../globals';
import { andThen, isPromise, MaybeAsync } from '../../helpers/maybeAsync';
import {
    comparisonToCondition,
    conditionComparators,
    rulesToConditions,
} from '../../helpers/migrate';
import { getDeviceAreaId } from '../../helpers/utils';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import {
    DeepReadonly,
    HassArea,
    HassDevice,
    HassEntity,
    HassEntityRegistryEntry,
    HassFloor,
    HassLabel,
} from '../../types/home-assistant';
import { i18nKeyandParams } from '../../types/i18n';
import { NodeMessage } from '../../types/nodes';
import { GetEntitiesNode, GetEntitiesNodeProperties } from '.';
import { OutputType } from './const';
import { sortConditions } from './helpers';
import { Rule } from './types';

interface GetEntitiesControllerConstructor extends InputOutputControllerOptions<
    GetEntitiesNode,
    GetEntitiesNodeProperties
> {
    haBooleans: string[];
    homeAssistant: HomeAssistant;
}

/** What testing every entity against one message shares. */
interface Search {
    message: NodeMessage;
    jsonataService: JSONataService;
    typedInputService: TypedInputService;
    /** The condition each state rule is tested as, once it has been needed. */
    conditions: Map<Rule, ConditionGroup>;
}

const SendSplitController = SendSplitMixin(
    InputOutputController<GetEntitiesNode, GetEntitiesNodeProperties>,
);
export default class GetEntitiesController extends SendSplitController {
    #haBooleans: string[];
    #homeAssistant: HomeAssistant;
    // Store the current device and area to avoid multiple lookups
    #currentDevice: DeepReadonly<HassDevice> | undefined;
    #currentArea: DeepReadonly<HassArea> | undefined;
    #currentFloor: DeepReadonly<HassFloor> | undefined;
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

        return this.#getEntities(rules.value, message);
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
            const result = testConditions(conditions, {
                node: this.node,
                entity: entityState,
                message,
                getState: this.#getState,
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

    async #getEntities(
        rules: Rule[],
        message: NodeMessage,
    ): Promise<DeepReadonly<HassEntity>[]> {
        const filteredEntities: DeepReadonly<HassEntity>[] = [];
        const states = this.#homeAssistant.websocket.getStates();
        const sortedRules = sortConditions(rules);

        const jsonataService = this.jsonataService.forMessage();
        const search: Search = {
            message,
            jsonataService,
            typedInputService:
                this.typedInputService.forMessage(jsonataService),
            conditions: new Map(),
        };

        const stateKeys = Object.keys(states);
        for (let i = 0; i < stateKeys.length; i++) {
            const entityStateId = stateKeys[i];
            const entityState = states[entityStateId];

            this.#resetCurrent();

            const entity = this.#homeAssistant.websocket.getEntity(
                entityState.entity_id,
            );

            let matched = true;
            for (let j = 0; matched && j < sortedRules.length; j++) {
                const result = this.#checkRule(
                    sortedRules[j],
                    entityState,
                    entity,
                    search,
                );
                // Only wait for a rule that is asynchronous
                matched = isPromise(result) ? await result : result;
            }

            if (matched && entityState) {
                filteredEntities.push(entityState);
            }
        }

        return filteredEntities;
    }

    #checkRule(
        rule: Rule,
        entityState: DeepReadonly<HassEntity>,
        entity: DeepReadonly<HassEntityRegistryEntry> | undefined,
        search: Search,
    ): MaybeAsync<boolean> {
        if (
            rule.condition === PropertySelectorType.State ||
            // If the condition is not set, it is a state condition
            rule.condition === undefined
        ) {
            return this.#checkStateRule(rule, entityState, search);
        }

        if (rule.condition === PropertySelectorType.Label) {
            if (!entity) return false;

            return this.#checkLabelCondition(rule, entity, entityState, search);
        }

        const propertyValue = this.#getPropertyValue(
            rule.condition,
            rule.property,
            entity,
        );
        // A missing device, area or floor skips the entity; a null property,
        // such as an unrenamed device's name_by_user, is compared like any
        // other value
        if (propertyValue === undefined) return false;

        return andThen(this.#resolveValue(rule, entityState, search), (value) =>
            simpleComparison(
                rule.logic as ComparatorType,
                asText(propertyValue),
                asText(value),
            ),
        );
    }

    #resolveValue(
        rule: Rule,
        entityState: DeepReadonly<HassEntity>,
        { message, typedInputService }: Search,
    ): unknown {
        return typedInputService.resolve(
            rule.value,
            rule.valueType as TypedInputTypes,
            { message, entity: entityState },
        );
    }

    #checkStateRule(
        rule: Rule,
        entityState: DeepReadonly<HassEntity>,
        search: Search,
    ): MaybeAsync<boolean> {
        const { message, jsonataService, typedInputService } = search;

        if (conditionComparators.has(rule.logic)) {
            let condition = search.conditions.get(rule);
            if (!condition) {
                condition = {
                    condition: 'and',
                    conditions: [
                        comparisonToCondition({
                            property: rule.property,
                            operator: rule.logic,
                            value: rule.value,
                            valueType: rule.valueType,
                        }),
                    ],
                };
                search.conditions.set(rule, condition);
            }

            return testConditions(condition, {
                node: this.node,
                entity: entityState,
                message,
                getState: this.#getState,
                haBooleans: this.#haBooleans,
                jsonataService,
                typedInputService,
            });
        }

        if (rule.logic === ComparatorType.JSONata) {
            if (!rule.value) return true;
            return jsonataService
                .evaluate(rule.value, { message, entity: entityState })
                .then((result) => result === true);
        }

        const value = selectn(rule.property, entityState);
        if (value === undefined) return false;

        if (rule.logic === ComparatorType.InGroup) {
            // An entity value is a path into the entity being tested
            const groupId =
                rule.valueType === TypedInputTypes.Entity
                    ? selectn(rule.value, entityState)
                    : this.#resolveValue(rule, entityState, search);

            return andThen(groupId, (id: string) => {
                const group = this.#getState(id);
                const members: unknown = selectn('attributes.entity_id', group);
                return Array.isArray(members) && members.includes(value);
            });
        }

        // An operator only the registry rules offer, such as is null, which
        // can come from msg.payload.rules. It passes a value that is set.
        return Boolean(value);
    }

    #getState = (entityId: string) =>
        this.#homeAssistant.websocket.getState(entityId);

    #checkLabelCondition(
        rule: Rule,
        entity: DeepReadonly<HassEntityRegistryEntry>,
        entityState: DeepReadonly<HassEntity>,
        search: Search,
    ): MaybeAsync<boolean> {
        return andThen(this.#resolveValue(rule, entityState, search), (value) =>
            this.#hasLabel(rule, entity, value),
        );
    }

    #hasLabel(
        rule: Rule,
        entity: DeepReadonly<HassEntityRegistryEntry>,
        value: unknown,
    ): boolean {
        const labelIds = [
            ...(entity.labels ?? []),
            ...(this.#getDevice(entity)?.labels ?? []),
            ...(this.#getArea(entity)?.labels ?? []),
        ];
        const isNegativeComparison =
            rule.logic === ComparatorType.IsNot ||
            rule.logic === ComparatorType.DoesNotInclude;
        const comparison =
            rule.logic === ComparatorType.IsNot
                ? ComparatorType.Is
                : rule.logic === ComparatorType.DoesNotInclude
                  ? ComparatorType.Includes
                  : (rule.logic as ComparatorType);
        const hasMatchingLabel = labelIds.some((labelId) => {
            const label = this.#homeAssistant.websocket.getLabel(labelId);
            if (!label) return false;

            return simpleComparison(
                comparison,
                label[rule.property as keyof HassLabel] as string,
                value,
            );
        });

        return isNegativeComparison ? !hasMatchingLabel : hasMatchingLabel;
    }

    #getPropertyValue(
        condition: PropertySelectorType,
        property: string,
        entity: DeepReadonly<HassEntityRegistryEntry> | undefined,
    ) {
        if (!entity) return undefined;

        switch (condition) {
            case PropertySelectorType.Device:
                return this.#getDevice(entity)?.[property as keyof HassDevice];
            case PropertySelectorType.Area:
                return this.#getArea(entity)?.[property as keyof HassArea];
            case PropertySelectorType.Floor:
                return this.#getFloor(entity)?.[property as keyof HassFloor];
            default:
                return undefined;
        }
    }

    #getDevice(
        entity: DeepReadonly<HassEntityRegistryEntry>,
    ): DeepReadonly<HassDevice> | undefined {
        if (!this.#currentDevice && entity.device_id) {
            this.#currentDevice = this.#homeAssistant.websocket.getDevice(
                entity.device_id,
            );
        }

        return this.#currentDevice;
    }

    #getArea(
        entity: DeepReadonly<HassEntityRegistryEntry>,
    ): DeepReadonly<HassArea> | undefined {
        if (this.#currentArea) {
            return this.#currentArea;
        }

        if (entity.area_id) {
            this.#currentArea = this.#homeAssistant.websocket.getArea(
                entity.area_id,
            );
        }

        if (!this.#currentArea && entity.device_id) {
            const device = this.#getDevice(entity);
            const areaId = getDeviceAreaId(device, (id) =>
                this.#homeAssistant.websocket.getDevice(id),
            );
            if (areaId) {
                this.#currentArea =
                    this.#homeAssistant.websocket.getArea(areaId);
            }
        }

        return this.#currentArea;
    }

    #getFloor(
        entity: DeepReadonly<HassEntityRegistryEntry>,
    ): DeepReadonly<HassFloor> | undefined {
        if (this.#currentFloor) {
            return this.#currentFloor;
        }

        const area = this.#getArea(entity);

        if (area?.floor_id) {
            this.#currentFloor = this.#homeAssistant.websocket.getFloor(
                area.floor_id,
            );
        }

        return this.#currentFloor;
    }

    #resetCurrent() {
        this.#currentDevice = undefined;
        this.#currentArea = undefined;
        this.#currentFloor = undefined;
    }
}
