import { NodeAPI } from 'node-red';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { IdSelectorType } from '../../../../src/common/const';
import { IssueType } from '../../../../src/common/services/IssueService';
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
    Constraint,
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
});
