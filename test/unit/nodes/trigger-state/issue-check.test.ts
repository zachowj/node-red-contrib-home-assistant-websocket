import { NodeAPI } from 'node-red';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { IdSelectorType } from '../../../../src/common/const';
import { IssueType } from '../../../../src/common/services/IssueService/const';
import { TransformType } from '../../../../src/common/TransformState';
import {
    ComparatorType,
    NodeType,
    TypedInputTypes,
} from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import { homeAssistantConnections } from '../../../../src/homeAssistant';
import { TriggerStateProperties } from '../../../../src/nodes/trigger-state';
import {
    ComparatorPropertyType,
    Constraint,
    CustomOutput,
    MessageType,
    PropertyType,
    TargetType,
} from '../../../../src/nodes/trigger-state/const';
import issueCheck from '../../../../src/nodes/trigger-state/issue-check';
import { entity, seed } from '../../../helpers/controllerTestUtils';

const SERVER_ID = 'trigger-state-issue-check-server';

function makeConfig(
    overrides: Partial<TriggerStateProperties> = {},
): TriggerStateProperties {
    return {
        id: 'node-1',
        type: NodeType.TriggerState,
        name: 'Trigger State',
        z: 'flow-1',
        version: 5,
        server: SERVER_ID,
        debugEnabled: false,
        entities: {
            [IdSelectorType.Entity]: ['light.known'],
            [IdSelectorType.Substring]: [],
            [IdSelectorType.Regex]: [],
        },
        constraints: [],
        customOutputs: [],
        outputInitially: false,
        stateType: TransformType.String,
        enableInput: false,
        exposeAsEntityConfig: '',
        ...overrides,
    } as TriggerStateProperties;
}

function makeConstraint(overrides: Partial<Constraint> = {}): Constraint {
    return {
        targetType: TargetType.EntityId,
        targetValue: 'sensor.missing',
        propertyType: PropertyType.CurrentState,
        propertyValue: 'new_state.state',
        comparatorType: ComparatorType.Is,
        comparatorValueDatatype: TypedInputTypes.String,
        comparatorValue: 'on',
        ...overrides,
    };
}

describe('trigger-state issueCheck', () => {
    beforeEach(() => {
        const nodeApi = mock<NodeAPI>();
        nodeApi._ = vi.fn(
            (key: string, params?: Record<string, unknown>) =>
                `${key}:${JSON.stringify(params)}`,
        ) as unknown as NodeAPI['_'];
        (nodeApi as any).nodes = {
            getNode: (id: string) => (id === SERVER_ID ? { id } : null),
        };
        setRED(nodeApi);

        const { homeAssistant, websocket } = seed({
            'light.known': entity('light.known', 'on'),
            'sensor.known': entity('sensor.known', '42'),
        });
        vi.spyOn(websocket, 'isStatesLoaded', 'get').mockReturnValue(true);
        homeAssistantConnections.set(SERVER_ID, homeAssistant);
    });

    afterEach(() => {
        homeAssistantConnections.delete(SERVER_ID);
    });

    it('reports a StateId issue when a constraint targets an unknown entity_id', () => {
        const issues = issueCheck(
            makeConfig({
                constraints: [
                    makeConstraint({
                        targetType: TargetType.EntityId,
                        targetValue: 'sensor.missing',
                    }),
                ],
            }),
        );

        expect(issues).toEqual([
            {
                type: IssueType.StateId,
                identity: 'sensor.missing',
                message:
                    'home-assistant.service.issue.entity_not_found:{"entity_id":"sensor.missing"}',
            },
        ]);
    });

    it('reports no issues for a known constraint target or a this_entity constraint', () => {
        const issues = issueCheck(
            makeConfig({
                constraints: [
                    makeConstraint({
                        targetType: TargetType.EntityId,
                        targetValue: 'sensor.known',
                    }),
                    makeConstraint({
                        targetType: TargetType.ThisEntity,
                        targetValue: 'sensor.does_not_exist',
                    }),
                ],
            }),
        );

        expect(issues).toEqual([]);
    });

    it('deduplicates an unknown entity referenced by multiple constraints or watched entities', () => {
        const issues = issueCheck(
            makeConfig({
                entities: {
                    [IdSelectorType.Entity]: ['light.known', 'sensor.dup'],
                    [IdSelectorType.Substring]: [],
                    [IdSelectorType.Regex]: [],
                },
                constraints: [
                    makeConstraint({
                        targetType: TargetType.EntityId,
                        targetValue: 'sensor.missing',
                    }),
                    makeConstraint({
                        targetType: TargetType.EntityId,
                        targetValue: 'sensor.missing',
                    }),
                    makeConstraint({
                        targetType: TargetType.EntityId,
                        targetValue: 'sensor.dup',
                    }),
                ],
            }),
        );

        expect(issues.map((i) => i.identity)).toEqual([
            'sensor.dup',
            'sensor.missing',
        ]);
    });

    describe('habool rows', () => {
        const thisEntity = (overrides: Partial<Constraint> = {}) =>
            makeConstraint({
                targetType: TargetType.ThisEntity,
                targetValue: '',
                comparatorValueDatatype: 'habool' as TypedInputTypes,
                comparatorValue: '',
                ...overrides,
            });
        const output = (
            overrides: Partial<CustomOutput> = {},
        ): CustomOutput => ({
            messageType: MessageType.Default,
            messageValue: '',
            messageValueType: TypedInputTypes.JSON,
            comparatorPropertyType: ComparatorPropertyType.CurrentState,
            comparatorPropertyValue: 'new_state.state',
            comparatorType: ComparatorType.Includes,
            comparatorValue: '',
            comparatorValueDataType: 'habool' as TypedInputTypes,
            ...overrides,
        });
        const issue = (key: string, identity: string, row: number) => ({
            type: IssueType.InvalidConfig,
            identity,
            message: `trigger-state.issue.${key}:{"row":${row}}`,
        });

        it.each(['<', '<=', '>', '>='] as ComparatorType[])(
            'reports %s in a condition and in an output',
            (comparatorType) => {
                const issues = issueCheck(
                    makeConfig({
                        constraints: [
                            thisEntity({
                                comparatorType: ComparatorType.Includes,
                            }),
                            thisEntity({ comparatorType }),
                        ],
                        customOutputs: [output({ comparatorType })],
                    }),
                );

                expect(issues).toEqual([
                    issue('habool_comparator_condition', 'condition-2', 2),
                    issue('habool_comparator_output', 'output-1', 1),
                ]);
            },
        );

        it('reports nothing for includes or does not include', () => {
            const issues = issueCheck(
                makeConfig({
                    constraints: [
                        thisEntity({ comparatorType: ComparatorType.Includes }),
                    ],
                    customOutputs: [
                        output({
                            comparatorType: ComparatorType.DoesNotInclude,
                        }),
                    ],
                }),
            );

            expect(issues).toEqual([]);
        });

        it('reports any comparator on a cast state', () => {
            const issues = issueCheck(
                makeConfig({
                    stateType: TransformType.Home_Assistant_Boolean,
                    constraints: [
                        thisEntity({ comparatorType: ComparatorType.Includes }),
                        thisEntity({
                            targetType: TargetType.EntityId,
                            targetValue: 'sensor.known',
                            comparatorType: ComparatorType.Includes,
                        }),
                    ],
                    customOutputs: [output()],
                }),
            );

            expect(issues).toEqual([
                issue('habool_cast_state_condition', 'condition-1', 1),
                issue('habool_cast_state_output', 'output-1', 1),
            ]);
        });

        it('reports nothing for an output that is always sent', () => {
            const issues = issueCheck(
                makeConfig({
                    customOutputs: [
                        output({
                            comparatorPropertyType:
                                ComparatorPropertyType.Always,
                            comparatorType: ComparatorType.IsLessThan,
                        }),
                    ],
                }),
            );

            expect(issues).toEqual([]);
        });
    });
});
