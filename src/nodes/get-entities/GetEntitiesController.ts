import { shuffle } from 'lodash';
import selectn from 'selectn';

import { evaluateConditions } from '../../common/conditions/evaluateConditions';
import { PropertySelectorType } from '../../common/const';
import InputOutputController, {
    InputOutputControllerOptions,
    InputProperties,
} from '../../common/controllers/InputOutputController';
import SendSplitMixin from '../../common/controllers/SendSplitMixin';
import { ComparatorType, TypedInputTypes } from '../../const';
import { comparisonToCondition } from '../../helpers/migrate';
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
import { simpleComparison } from './operators';
import { Rule } from './types';

interface GetEntitiesControllerConstructor extends InputOutputControllerOptions<
    GetEntitiesNode,
    GetEntitiesNodeProperties
> {
    haBooleans: string[];
    homeAssistant: HomeAssistant;
}

/** The state rule operators that are tested the way conditions test them. */
const conditionOperators = new Set<string>([
    ComparatorType.Is,
    ComparatorType.IsNot,
    ComparatorType.IsLessThan,
    ComparatorType.IsLessThanOrEqual,
    ComparatorType.IsGreaterThan,
    ComparatorType.IsGreaterThanOrEqual,
    ComparatorType.Includes,
    ComparatorType.DoesNotInclude,
    ComparatorType.Contains,
    ComparatorType.StartsWith,
    ComparatorType.Regex,
    ComparatorType.IsTrue,
    ComparatorType.IsFalse,
]);

/**
 * A number as its text, so a numeric registry property such as a floor's
 * level matches the String value the editor offers.
 */
const asText = (value: unknown) =>
    typeof value === 'number' ? String(value) : value;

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

        const entities = await this.#getEntities(
            parsedMessage.rules.value,
            message,
        );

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

    async #getEntities(
        conditions: Rule[],
        message: NodeMessage,
    ): Promise<DeepReadonly<HassEntity>[]> {
        const filteredEntities: DeepReadonly<HassEntity>[] = [];
        const states = this.#homeAssistant.websocket.getStates();
        const sortedConditions = sortConditions(conditions);

        const stateKeys = Object.keys(states);
        for (let i = 0; i < stateKeys.length; i++) {
            const entityStateId = stateKeys[i];
            const entityState = states[entityStateId];

            this.#resetCurrent();

            const entity = this.#homeAssistant.websocket.getEntity(
                entityState.entity_id,
            );

            const ruleMatched = await this.#checkConditions(
                sortedConditions,
                entityState,
                entity,
                message,
            );

            if (ruleMatched && entityState) {
                filteredEntities.push(entityState);
            }
        }

        return filteredEntities;
    }

    async #checkConditions(
        conditions: Rule[],
        entityState: DeepReadonly<HassEntity>,
        entity: DeepReadonly<HassEntityRegistryEntry> | undefined,
        message: NodeMessage,
    ): Promise<boolean> {
        for (let i = 0; i < conditions.length; i++) {
            const rule = conditions[i];
            if (
                rule.condition === PropertySelectorType.State ||
                // If the condition is not set, it is a state condition
                rule.condition === undefined
            ) {
                if (!(await this.#checkStateRule(rule, entityState, message))) {
                    return false;
                }
            } else if (rule.condition === PropertySelectorType.Label) {
                if (!entity) return false;

                const labelCheck = await this.#checkLabelCondition(
                    rule,
                    entity,
                    entityState,
                    message,
                );

                if (!labelCheck) {
                    return false;
                }
            } else {
                const propertyValue = this.#getPropertyValue(
                    rule.condition,
                    rule.property,
                    entity,
                );
                // A missing device, area or floor skips the entity; a null
                // property, such as an unrenamed device's name_by_user, is
                // compared like any other value
                if (propertyValue === undefined) return false;

                const result = simpleComparison(
                    rule.logic as ComparatorType,
                    asText(propertyValue),
                    asText(
                        await this.typedInputService.getValue(
                            rule.value,
                            rule.valueType as TypedInputTypes,
                            {
                                message,
                                entity: entityState,
                            },
                        ),
                    ),
                );

                if (!result) {
                    return false;
                }
            }
        }

        return true;
    }

    async #checkStateRule(
        rule: Rule,
        entityState: DeepReadonly<HassEntity>,
        message: NodeMessage,
    ): Promise<boolean> {
        if (conditionOperators.has(rule.logic)) {
            return evaluateConditions(
                {
                    condition: 'and',
                    conditions: [
                        comparisonToCondition({
                            property: rule.property,
                            operator: rule.logic,
                            value: rule.value,
                            valueType: rule.valueType,
                        }),
                    ],
                },
                {
                    node: this.node,
                    entity: entityState,
                    message,
                    getState: this.#homeAssistant.websocket.getState.bind(
                        this.#homeAssistant.websocket,
                    ),
                    haBooleans: this.#haBooleans,
                    jsonataService: this.jsonataService,
                    typedInputService: this.typedInputService,
                },
            );
        }

        if (rule.logic === ComparatorType.JSONata) {
            if (!rule.value) return true;
            const result = await this.jsonataService.evaluate(rule.value, {
                message,
                entity: entityState,
            });
            return result === true;
        }

        const value = selectn(rule.property, entityState);
        if (value === undefined) return false;

        if (rule.logic === ComparatorType.InGroup) {
            // An entity value is a path into the entity being tested
            const groupId =
                rule.valueType === TypedInputTypes.Entity
                    ? selectn(rule.value, entityState)
                    : await this.typedInputService.getValue(
                          rule.value,
                          rule.valueType as TypedInputTypes,
                          { message, entity: entityState },
                      );
            const group = this.#homeAssistant.websocket.getState(groupId);
            const members: unknown = selectn('attributes.entity_id', group);
            return Array.isArray(members) && members.includes(value);
        }

        // An operator only the registry rules offer, such as is null, which
        // can come from msg.payload.rules. It passes a value that is set.
        return Boolean(value);
    }

    async #checkLabelCondition(
        rule: Rule,
        entity: DeepReadonly<HassEntityRegistryEntry>,
        entityState: DeepReadonly<HassEntity>,
        message: NodeMessage,
    ): Promise<boolean> {
        const value = await this.typedInputService.getValue(
            rule.value,
            rule.valueType as TypedInputTypes,
            { message, entity: entityState },
        );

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
