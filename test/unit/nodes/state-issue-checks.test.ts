import { NodeAPI } from 'node-red';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { Issue, IssueType } from '../../../src/common/services/IssueService';
import { NodeType } from '../../../src/const';
import { setRED } from '../../../src/globals';
import { homeAssistantConnections } from '../../../src/homeAssistant';
import currentStateCheck, {
    isCurrentStateNodeProperties,
} from '../../../src/nodes/current-state/issue-check';
import getHistoryCheck, {
    isGetHistoryNodeProperties,
} from '../../../src/nodes/get-history/issue-check';
import pollStateCheck, {
    isPollStateNodeProperties,
} from '../../../src/nodes/poll-state/issue-check';
import zoneCheck, {
    isZoneNodeProperties,
} from '../../../src/nodes/zone/issue-check';
import { entity, seed } from '../../helpers/controllerTestUtils';

const SERVER_ID = 'state-issue-check-server';
const NOT_FOUND = 'home-assistant.service.issue.entity_not_found';
const DEPRECATED = 'home-assistant.service.issue.deprecated_state_type_config';

type Check = (config: any) => Issue[];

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
        'zone.home': entity('zone.home', 'zoning'),
    });
    // seed() leaves the private statesLoaded flag false
    vi.spyOn(websocket, 'isStatesLoaded', 'get').mockReturnValue(true);
    homeAssistantConnections.set(SERVER_ID, homeAssistant);
});

afterEach(() => {
    homeAssistantConnections.delete(SERVER_ID);
});

describe('entity existence checks', () => {
    const base = { id: 'n1', server: SERVER_ID };
    const cases: [string, Check, Record<string, unknown>, string][] = [
        [
            'current-state',
            currentStateCheck,
            { state_type: 'str' },
            'entity_id',
        ],
        ['poll-state', pollStateCheck, {}, 'entityId'],
        [
            'get-history',
            getHistoryCheck,
            { entityIdType: 'equals' },
            'entityId',
        ],
    ];

    describe.each(cases)('%s', (_name, check, extra, prop) => {
        it('reports nothing for a known entity', () => {
            expect(check({ ...base, ...extra, [prop]: 'light.known' })).toEqual(
                [],
            );
        });

        it('reports an unknown entity', () => {
            const issues = check({ ...base, ...extra, [prop]: 'light.gone' });

            expect(issues).toEqual([
                expect.objectContaining({
                    type: IssueType.StateId,
                    identity: 'light.gone',
                    message: expect.stringContaining(NOT_FOUND),
                }),
            ]);
        });

        it('ignores an empty entity id', () => {
            expect(check({ ...base, ...extra, [prop]: '' })).toEqual([]);
        });
    });
});

describe('deprecated state_type', () => {
    const cases: [string, Check, Record<string, unknown>][] = [
        ['current-state', currentStateCheck, { entity_id: 'light.known' }],
        ['poll-state', pollStateCheck, { entityId: 'light.known' }],
    ];

    describe.each(cases)('%s', (_name, check, extra) => {
        it('reports a non-string state_type', () => {
            const issues = check({
                id: 'n1',
                server: SERVER_ID,
                ...extra,
                state_type: 'num',
            });

            expect(issues).toEqual([
                expect.objectContaining({
                    type: IssueType.DeprecatedConfig,
                    identity: 'state_type',
                    message: expect.stringContaining(DEPRECATED),
                }),
            ]);
        });

        it('accepts state_type str', () => {
            expect(
                check({
                    id: 'n1',
                    server: SERVER_ID,
                    ...extra,
                    state_type: 'str',
                }),
            ).toEqual([]);
        });
    });

    it('poll-state accepts a missing state_type', () => {
        expect(
            pollStateCheck({
                id: 'n1',
                server: SERVER_ID,
                entityId: 'light.known',
            } as any),
        ).toEqual([]);
    });
});

describe('get-history', () => {
    it.each([
        ['entityIdType is not equals', { entityIdType: 'includes' }],
        ['entityId is not set', { entityIdType: 'equals', entityId: '' }],
    ])('skips the check when %s', (_label, extra) => {
        expect(
            getHistoryCheck({
                id: 'n1',
                server: SERVER_ID,
                entityId: 'light.gone',
                ...extra,
            } as any),
        ).toEqual([]);
    });
});

describe('zone', () => {
    const config = (entities: string[], zones: string[]) =>
        ({ id: 'n1', server: SERVER_ID, entities, zones }) as any;

    it('reports nothing when entities and zones exist', () => {
        expect(zoneCheck(config(['light.known'], ['zone.home']))).toEqual([]);
    });

    it('reports a missing entity and a missing zone separately', () => {
        const issues = zoneCheck(config(['light.gone'], ['zone.gone']));

        expect(issues).toEqual([
            expect.objectContaining({
                type: IssueType.StateId,
                identity: 'light.gone',
                message: expect.stringContaining(NOT_FOUND),
            }),
            expect.objectContaining({
                type: IssueType.StateId,
                identity: 'zone.gone',
                message: expect.stringContaining(
                    'home-assistant.service.issue.zone_not_found',
                ),
            }),
        ]);
    });
});

describe('node type guards', () => {
    it.each([
        ['current-state', isCurrentStateNodeProperties, NodeType.CurrentState],
        ['get-history', isGetHistoryNodeProperties, NodeType.GetHistory],
        ['poll-state', isPollStateNodeProperties, NodeType.PollState],
        ['zone', isZoneNodeProperties, NodeType.Zone],
    ])('%s guard matches only its own type', (_name, guard, type) => {
        expect(guard({ type } as any)).toBe(true);
        expect(guard({ type: NodeType.Tag } as any)).toBe(false);
    });
});
