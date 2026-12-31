import { NodeAPI } from 'node-red';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { IssueType } from '../../../../src/common/services/IssueService/const';
import { getCheckIssues } from '../../../../src/common/services/IssueService/references';
import { NodeType, TypedInputTypes } from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import { homeAssistantConnections } from '../../../../src/homeAssistant';
import { ActionNodeProperties } from '../../../../src/nodes/action';
import issueCheck from '../../../../src/nodes/action/issue-check';
import { FIXED_VALUE } from '../../../../src/nodes/action/shared';
import { entity, seed } from '../../../helpers/controllerTestUtils';

const SERVER_ID = 'action-issue-check-server';

function makeConfig(
    overrides: Partial<ActionNodeProperties> = {},
): ActionNodeProperties {
    return {
        id: 'node-1',
        type: NodeType.Action,
        server: SERVER_ID,
        action: 'light.turn_on',
        actionFields: {},
        data: '',
        dataType: TypedInputTypes.JSON,
        entityId: ['light.kitchen'],
        mergeContext: '',
        mustacheAltTags: false,
        queue: 'none',
        outputProperties: [],
        blockInputOverrides: false,
        ...overrides,
    } as ActionNodeProperties;
}

describe('action issueCheck', () => {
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
            'light.kitchen': entity('light.kitchen', 'off'),
        });
        websocket.services = {
            light: {
                turn_on: {
                    fields: {
                        entity_id: {},
                    },
                },
            },
        };
        vi.spyOn(websocket, 'isStatesLoaded', 'get').mockReturnValue(true);
        homeAssistantConnections.set(SERVER_ID, homeAssistant);
    });

    afterEach(() => {
        homeAssistantConnections.delete(SERVER_ID);
    });

    it('does not report entity_id_target_data for a fixed entity_id field', () => {
        const { issues } = issueCheck(
            makeConfig({
                actionFields: {
                    entity_id: { type: FIXED_VALUE, value: 'light.kitchen' },
                },
            }),
        );

        expect(issues).toEqual([]);
    });

    it('does not report entity_id_target_data for non-blank dynamic fields', () => {
        for (const type of [
            TypedInputTypes.JSONata,
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
        ]) {
            const { issues } = issueCheck(
                makeConfig({
                    actionFields: {
                        entity_id: { type, value: 'payload.entity_id' },
                    },
                }),
            );

            expect(issues).toEqual([]);
        }
    });

    it('reports entity_id_target_data when the entity_id field is missing or empty', () => {
        const missing = issueCheck(makeConfig()).issues;
        expect(missing).toEqual([
            expect.objectContaining({
                type: IssueType.EntityId,
                identity: 'light.kitchen',
                message: expect.stringContaining(
                    'home-assistant.service.issue.entity_id_target_data',
                ),
            }),
        ]);

        for (const value of ['', null, false, 0]) {
            const { issues: emptyFixed } = issueCheck(
                makeConfig({
                    actionFields: {
                        entity_id: { type: FIXED_VALUE, value },
                    },
                }),
            );
            expect(emptyFixed).toEqual([
                expect.objectContaining({
                    type: IssueType.EntityId,
                    identity: 'light.kitchen',
                }),
            ]);
        }

        for (const value of ['  ', undefined, null]) {
            const { issues: blankDynamic } = issueCheck(
                makeConfig({
                    actionFields: {
                        entity_id: { type: TypedInputTypes.JSONata, value },
                    },
                }),
            );
            expect(blankDynamic).toEqual([
                expect.objectContaining({
                    type: IssueType.EntityId,
                    identity: 'light.kitchen',
                }),
            ]);
        }
    });

    it('does not report entity_id_target_data when Data sets entity_id', () => {
        const { issues } = issueCheck(
            makeConfig({
                data: '{"entity_id":"light.kitchen"}',
            }),
        );

        expect(issues).toEqual([]);
    });

    it('skips the check when Data is not valid JSON', () => {
        const { issues } = issueCheck(makeConfig({ data: '{' }));

        expect(issues).toEqual([]);
    });

    it('handles a node without actionFields without throwing', () => {
        const config = makeConfig();
        delete (config as Partial<ActionNodeProperties>).actionFields;

        expect(issueCheck(config).issues).toEqual([
            expect.objectContaining({
                type: IssueType.EntityId,
                identity: 'light.kitchen',
            }),
        ]);
    });

    it('names its action and targets, leaving out `all`', () => {
        const config = makeConfig({
            entityId: ['all', 'light.kitchen'],
            deviceId: ['d1'],
            areaId: ['a1'],
            floorId: ['f1'],
            labelId: ['l1'],
        });

        expect(issueCheck(config).references).toEqual([
            { kind: 'action', ids: 'light.turn_on' },
            { kind: 'entity', ids: ['light.kitchen'], role: 'target' },
            { kind: 'device', ids: ['d1'], role: 'target' },
            { kind: 'area', ids: ['a1'], role: 'target' },
            { kind: 'floor', ids: ['f1'], role: 'target' },
            { kind: 'label', ids: ['l1'], role: 'target' },
        ]);
    });

    // Versions 1 to 3 store a string, and a locked tab's nodes stay unmigrated
    it.each([
        ['', []],
        ['all', []],
        ['light.kitchen', []],
        ['light.gone', ['light.gone']],
    ])('checks the unmigrated entityId %j', (entityId, missing) => {
        const config = makeConfig({ entityId: entityId as any });

        expect(
            getCheckIssues(config, issueCheck(config)).map(
                ({ identity }) => identity,
            ),
        ).toEqual(missing);
    });

    const allIssues = (action: string) => {
        const config = makeConfig({ action, entityId: [] });
        return getCheckIssues(config, issueCheck(config));
    };

    it.each(['Light.Turn_ON', 'light .turn_on ', ' light. turn_on'])(
        'accepts the known action %j',
        (action) => {
            expect(allIssues(action)).toEqual([]);
        },
    );

    it.each(['light', 'light.', '.turn_on'])(
        'reports the action %j as invalid',
        (action) => {
            expect(allIssues(action)).toEqual([
                expect.objectContaining({
                    type: IssueType.InvalidAction,
                    identity: action,
                }),
            ]);
        },
    );
});
