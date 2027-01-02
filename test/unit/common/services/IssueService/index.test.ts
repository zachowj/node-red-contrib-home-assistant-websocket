import { EventEmitter } from 'events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { IssueUpdate } from '../../../../../src/common/services/IssueService';
import { IssueType } from '../../../../../src/common/services/IssueService/const';

const storage = vi.hoisted(() => ({
    /** Node ids hidden by an older release */
    hidden: [] as string[],
    hiddenTypes: {} as Record<string, string[]>,
    notices: {
        dismissed: {} as Record<string, string[]>,
        inputs: {} as Record<string, string[]>,
    },
    ready: true,
    whenReady: (): Promise<void> => Promise.resolve(),
    saveIssues: (types: Record<string, string[]>): Promise<void> => {
        storage.hidden = [];
        storage.hiddenTypes = types;
        return Promise.resolve();
    },
}));

vi.mock('../../../../../src/common/services/StorageService', () => ({
    default: {
        getIssues: () => storage.hidden,
        getNotices: () => structuredClone(storage.notices),
        updateNotices: (update: (n: typeof storage.notices) => void) => {
            update(storage.notices);
            return Promise.resolve();
        },
        getHiddenTypes: () => structuredClone(storage.hiddenTypes),
        saveIssues: (types: Record<string, string[]>) =>
            storage.saveIssues(types),
        whenReady: () => storage.whenReady(),
        isReady: () => storage.ready,
    },
}));

const SIX_HOURS = 6 * 60 * 60 * 1000;

// a current-state node only has a StateId issue when its entity is missing
const stateNode = (id: string, entityId: string, extra = {}) => ({
    id,
    type: 'api-current-state',
    z: 'tab1',
    server: 'srv1',
    entity_id: entityId,
    state_type: 'str',
    ...extra,
});

describe('IssueService', () => {
    let redEvents: EventEmitter;
    let eventBus: EventEmitter;
    let flows: any[];
    let states: Set<string>;
    let websocket: Record<string, any>;
    let logError: ReturnType<typeof vi.fn>;
    let updates: IssueUpdate[] | undefined;
    let issueService: (typeof import('../../../../../src/common/services/IssueService'))['default'];

    // each test gets a fresh singleton
    const load = async () => {
        vi.resetModules();
        const { setRED } = await import('../../../../../src/globals');
        const { homeAssistantConnections } =
            await import('../../../../../src/homeAssistant');
        setRED({
            events: redEvents,
            nodes: {
                getNode: (id: string) => ({ id }),
                eachNode: (cb: any) => flows.forEach(cb),
            },
            log: { debug: () => {}, error: logError },
            _: (key: string, data?: any) =>
                data ? `${key}:${JSON.stringify(data)}` : key,
        } as any);
        homeAssistantConnections.set('srv1', {
            eventBus,
            websocket,
        } as any);
        issueService = (
            await import('../../../../../src/common/services/IssueService')
        ).default;
    };

    const init = async () => {
        issueService.init((issues) => {
            updates = issues;
        });
        // let the stored hidden issues load
        await vi.waitFor(() => expect(updates).toBeDefined());
    };

    const fullDeploy = () =>
        redEvents.emit('flows:started', {
            type: 'full',
            config: { flows, rev: '1' },
        });

    const partialDeploy = (diff: {
        added?: string[];
        changed?: string[];
        removed?: string[];
    }) =>
        redEvents.emit('flows:started', {
            type: 'nodes',
            config: { flows, rev: '2' },
            diff: { added: [], changed: [], removed: [], ...diff },
        });

    const issueIds = () => updates?.map((u) => u.nodeId).sort();

    beforeEach(async () => {
        redEvents = new EventEmitter();
        eventBus = new EventEmitter();
        flows = [{ id: 'tab1', type: 'tab' }];
        states = new Set();
        websocket = {
            isAllRegistriesLoaded: true,
            isStatesLoaded: true,
            getState: (id: string) => (states.has(id) ? { id } : undefined),
        };
        logError = vi.fn();
        updates = undefined;
        storage.hidden = [];
        storage.hiddenTypes = {};
        storage.notices = { dismissed: {}, inputs: {} };
        storage.ready = true;
        storage.whenReady = () => Promise.resolve();
        storage.saveIssues = (types) => {
            storage.hidden = [];
            storage.hiddenTypes = types;
            return Promise.resolve();
        };
        await load();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('init', () => {
        it('accepts an array of handlers and ignores a second init', async () => {
            const first = vi.fn();
            const second = vi.fn();
            issueService.init([first, second]);
            issueService.init(vi.fn());
            await vi.waitFor(() => expect(second).toHaveBeenCalledWith([]));

            expect(first).toHaveBeenCalledWith([]);
            expect(redEvents.listenerCount('flows:started')).toBe(1);
        });

        it('logs when storage fails to load', async () => {
            const error = new Error('storage failed');
            storage.whenReady = () => Promise.reject(error);
            issueService.init();

            await vi.waitFor(() =>
                expect(logError).toHaveBeenCalledWith(error),
            );
        });
    });

    describe('deploys', () => {
        it('checks only changed and added nodes on a partial deploy', async () => {
            flows.push(
                stateNode('changed', 'sensor.missing'),
                stateNode('added', 'sensor.missing'),
                stateNode('untouched', 'sensor.missing'),
            );
            await init();

            partialDeploy({ changed: ['changed', 'ghost'], added: ['added'] });

            expect(issueIds()).toEqual(['added', 'changed']);
        });

        it('removes issues of removed nodes and skips changed ones that were removed', async () => {
            flows.push(
                stateNode('a', 'sensor.missing'),
                stateNode('b', 'sensor.missing'),
            );
            await init();
            fullDeploy();
            expect(issueIds()).toEqual(['a', 'b']);

            partialDeploy({ changed: ['a'], removed: ['a', 'not-an-issue'] });

            expect(issueIds()).toEqual(['b']);
        });

        it('sends no update when a redeployed node has the same issues', async () => {
            flows.push(stateNode('a', 'sensor.missing'));
            const handler = vi.fn();
            await init();
            fullDeploy();
            issueService.addUpdateHandler(handler);

            partialDeploy({ changed: ['a'] });

            expect(handler).not.toHaveBeenCalled();
        });

        it('clears an issue when a redeployed node no longer has one', async () => {
            flows.push(stateNode('a', 'sensor.missing'));
            await init();
            fullDeploy();

            states.add('sensor.missing');
            partialDeploy({ changed: ['a'] });

            expect(updates).toEqual([]);
        });

        it('skips disabled nodes, nodes on disabled tabs and non Home Assistant nodes', async () => {
            flows.push(
                { id: 'tab2', type: 'tab', disabled: true },
                stateNode('disabled', 'sensor.missing', { d: true }),
                stateNode('on-disabled-tab', 'sensor.missing', { z: 'tab2' }),
                { id: 'debug', type: 'debug', z: 'tab1' },
                stateNode('enabled', 'sensor.missing'),
            );
            await init();

            fullDeploy();

            expect(issueIds()).toEqual(['enabled']);
        });
    });

    describe('when Home Assistant data is not loaded', () => {
        it('checks queued nodes once the registries load', async () => {
            websocket.isAllRegistriesLoaded = false;
            flows.push(
                stateNode('a', 'sensor.missing'),
                stateNode('b', 'sensor.missing'),
                stateNode('no-server', 'sensor.missing', { server: undefined }),
            );
            await init();

            fullDeploy();
            expect(updates).toEqual([]);

            websocket.isAllRegistriesLoaded = true;
            eventBus.emit('ha_client:registries_loaded');

            expect(issueIds()).toEqual(['a', 'b']);
        });
    });

    it('raises nothing for a reference while the states are not loaded', async () => {
        websocket.isStatesLoaded = false;
        flows.push(stateNode('a', 'sensor.missing'));
        await init();
        fullDeploy();

        expect(updates ?? []).toEqual([]);
    });

    describe('state changed listener', () => {
        it('clears the issue once the entity exists and stops listening', async () => {
            flows.push(stateNode('a', 'sensor.new'));
            await init();
            fullDeploy();
            const eventName = 'ha_events:state_changed:sensor.new';
            expect(eventBus.listenerCount(eventName)).toBe(1);

            // another entity, or the entity still missing, keeps the issue
            eventBus.emit(eventName, { entity_id: 'sensor.other' });
            eventBus.emit(eventName, { entity_id: 'sensor.new' });
            expect(issueIds()).toEqual(['a']);
            expect(eventBus.listenerCount(eventName)).toBe(1);

            states.add('sensor.new');
            eventBus.emit(eventName, { entity_id: 'sensor.new' });

            expect(updates).toEqual([]);
            expect(eventBus.listenerCount(eventName)).toBe(0);
        });
    });

    describe('references', () => {
        // What Home Assistant has; each row adds its thing to it
        let has: Set<string>;
        let services: Record<string, Record<string, any>>;

        beforeEach(async () => {
            has = new Set();
            services = { light: { turn_on: { fields: {} } } };
            const lookup = (kind: string) => (id: string) =>
                has.has(`${kind}:${id}`) ? { id } : undefined;
            Object.assign(websocket, {
                getState: lookup('entity'),
                getDevice: lookup('device'),
                getArea: lookup('area'),
                getFloor: lookup('floor'),
                getLabel: lookup('label'),
                getServices: () => services,
                getStates: () =>
                    Object.fromEntries(
                        [...has]
                            .filter((id) => id.startsWith('tag:'))
                            .map((id) => [
                                `tag.${id.slice(4)}`,
                                {
                                    entity_id: `tag.${id.slice(4)}`,
                                    attributes: { tag_id: id.slice(4) },
                                },
                            ]),
                    ),
            });
            await init();
        });

        const node = (type: string, config: Record<string, unknown>) => ({
            id: 'n',
            type,
            z: 'tab1',
            server: 'srv1',
            ...config,
        });
        const action = (config: Record<string, unknown>) =>
            node('api-call-service', {
                action: 'light.turn_on',
                data: '',
                ...config,
            });
        const messages = () =>
            updates?.flatMap(({ issues }) =>
                issues.map(({ type, message }) => [type, message]),
            );
        const message = (key: string, data: Record<string, string>) =>
            `home-assistant.service.issue.${key}:${JSON.stringify(data)}`;
        const appears = (thing: string, event: string, data?: unknown) => {
            has.add(thing);
            eventBus.emit(event, data);
        };
        const entityAppears = () =>
            appears('entity:x.y', 'ha_events:state_changed:x.y', {
                entity_id: 'x.y',
            });
        const tagChanged = (entityId: string, tagId: string) =>
            [
                'ha_events:state_changed',
                {
                    entity_id: entityId,
                    event: { new_state: { attributes: { tag_id: tagId } } },
                },
            ] as const;
        const entityRow = (type: string, config: Record<string, unknown>) => ({
            name: `entity of ${type}`,
            config: node(type, config),
            issue: [
                'stateId',
                message('entity_not_found', { entity_id: 'x.y' }),
            ],
            appear: entityAppears,
        });

        const conditions = (entity: string) => ({
            condition: 'and',
            conditions: [
                {
                    condition: 'entity',
                    entity,
                    property: 'state',
                    operator: 'is',
                },
            ],
        });
        const conditionRow = (
            type: string,
            config: Record<string, unknown>,
        ) => ({
            ...entityRow(type, { ...config, conditions: conditions('x.y') }),
            name: `condition entity of ${type}`,
            // the node's own entity, so only the condition's is missing
            given: ['entity:light.a'],
        });

        it.each([
            conditionRow('api-current-state', { entity_id: 'light.a' }),
            conditionRow('poll-state', { entityId: 'light.a' }),
            conditionRow('server-state-changed', {
                entities: { entity: ['light.a'] },
            }),
            conditionRow('ha-wait-until', {
                entities: { entity: ['light.a'] },
            }),
            conditionRow('ha-get-entities', {}),
            entityRow('api-current-state', { entity_id: 'x.y' }),
            entityRow('poll-state', { entityId: 'x.y' }),
            entityRow('ha-time', { entityId: 'x.y' }),
            entityRow('ha-events-calendar', { entityId: 'x.y' }),
            entityRow('server-state-changed', {
                entities: { entity: ['x.y'] },
            }),
            entityRow('ha-wait-until', { entities: { entity: ['x.y'] } }),
            entityRow('trigger-state', { entities: { entity: ['x.y'] } }),
            entityRow('api-get-history', {
                entityIdType: 'equals',
                entityId: 'x.y',
            }),
            entityRow('ha-zone', { entities: ['x.y'], zones: [] }),
            {
                name: 'zone',
                config: node('ha-zone', { entities: [], zones: ['x.y'] }),
                issue: [
                    'stateId',
                    message('zone_not_found', { zone_id: 'x.y' }),
                ],
                appear: entityAppears,
            },
            {
                name: 'target entity',
                config: action({ entityId: ['x.y'] }),
                issue: [
                    'stateId',
                    message('target_entity_not_found', { entity_id: 'x.y' }),
                ],
                appear: entityAppears,
            },
            {
                name: 'device',
                config: node('ha-device', { device: 'd1' }),
                issue: [
                    'deviceId',
                    message('device_not_found', { device_id: 'd1' }),
                ],
                appear: () => appears('device:d1', 'devices_updated'),
            },
            {
                name: 'target device',
                config: action({ deviceId: ['d1'] }),
                issue: [
                    'deviceId',
                    message('target_device_not_found', { device_id: 'd1' }),
                ],
                appear: () => appears('device:d1', 'devices_updated'),
            },
            {
                name: 'target area',
                config: action({ areaId: ['a1'] }),
                issue: [
                    'areaId',
                    message('target_area_not_found', { area_id: 'a1' }),
                ],
                appear: () => appears('area:a1', 'areas_updated'),
            },
            {
                name: 'target floor',
                config: action({ floorId: ['f1'] }),
                issue: [
                    'floorId',
                    message('target_floor_not_found', { floor_id: 'f1' }),
                ],
                appear: () => appears('floor:f1', 'floors_updated'),
            },
            {
                name: 'target label',
                config: action({ labelId: ['l1'] }),
                issue: [
                    'labelId',
                    message('target_label_not_found', { label_id: 'l1' }),
                ],
                appear: () => appears('label:l1', 'labels_updated'),
            },
            {
                name: 'action',
                config: action({ action: 'light.new' }),
                issue: [
                    'invalidAction',
                    message('invalid_action', { action: 'light.new' }),
                ],
                appear: () => {
                    services.light.new = {};
                    eventBus.emit('services_updated', services);
                },
            },
            {
                name: 'tag',
                config: node('ha-tag', { tags: ['t1'] }),
                issue: ['tagId', message('tag_not_found', { tag_id: 't1' })],
                appear: () => appears('tag:t1', ...tagChanged('tag.t1', 't1')),
            },
        ])(
            'raises the issue of a missing $name and clears it when it appears',
            ({ config, issue, appear, ...row }) => {
                if ('given' in row) row.given.forEach((t) => has.add(t));
                flows.push(config);
                fullDeploy();
                expect(messages()).toEqual([issue]);

                appear();

                expect(updates).toEqual([]);
                expect(
                    eventBus.eventNames().flatMap((e) => eventBus.listeners(e)),
                ).toEqual([]);
            },
        );

        it.each([
            ['an entity that is no tag', 'sensor.tag', 't1'],
            ['another tag', 'tag.t2', 't2'],
        ])(
            'does not read the states again on a change of %s',
            (_, entityId, tagId) => {
                flows.push(node('ha-tag', { tags: ['t1'] }));
                fullDeploy();
                const getStates = vi.spyOn(websocket, 'getStates');
                has.add('tag:t1');

                eventBus.emit(...tagChanged(entityId, tagId));

                expect(getStates).not.toHaveBeenCalled();
                expect(issueIds()).toEqual(['n']);
            },
        );

        it('checks the entity_id target again when the actions update', () => {
            services.light.turn_on.fields.entity_id = {};
            has.add('entity:light.a');
            flows.push(action({ entityId: ['light.a'] }));
            fullDeploy();
            expect(messages()).toEqual([
                [
                    'entityId',
                    message('entity_id_target_data', { entity_id: 'light.a' }),
                ],
            ]);

            delete services.light.turn_on.fields.entity_id;
            eventBus.emit('services_updated', services);

            expect(updates).toEqual([]);
        });

        it('reports an entity of both the node and a condition once', () => {
            flows.push(
                node('api-current-state', {
                    entity_id: 'x.y',
                    conditions: conditions('x.y'),
                }),
            );
            fullDeploy();

            expect(messages()).toHaveLength(1);
        });

        // eslint-disable-next-line no-template-curly-in-string
        it.each(['{{payload}}', '${ENTITY}', ''])(
            'raises nothing for a condition on "%s"',
            (entity) => {
                has.add('entity:light.a');
                flows.push(
                    node('api-current-state', {
                        entity_id: 'light.a',
                        conditions: conditions(entity),
                    }),
                );
                fullDeploy();

                expect(updates).toEqual([]);
            },
        );

        it('reports a thing named twice once', () => {
            flows.push(action({ entityId: ['x.y', 'x.y'] }));
            fullDeploy();

            expect(messages()).toHaveLength(1);
        });

        // eslint-disable-next-line no-template-curly-in-string
        it.each(['{{payload}}', '${ENTITY}'])(
            'raises nothing for %s',
            (value) => {
                flows.push(
                    action({
                        action: value,
                        entityId: [value],
                        deviceId: [value],
                        areaId: [value],
                        floorId: [value],
                        labelId: [value],
                    }),
                );
                fullDeploy();

                expect(updates).toEqual([]);
            },
        );
    });

    describe('periodic check', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        it('checks all enabled nodes every six hours', async () => {
            await init();
            flows.push(
                stateNode('a', 'sensor.missing'),
                stateNode('disabled', 'sensor.missing', { d: true }),
            );

            await vi.advanceTimersByTimeAsync(SIX_HOURS);

            expect(issueIds()).toEqual(['a']);
        });

        it('forgets hidden issues of deleted nodes', async () => {
            storage.hidden = ['deleted'];
            await init();

            await vi.advanceTimersByTimeAsync(SIX_HOURS);

            expect(storage.hidden).toEqual([]);
        });

        it('waits until storage is ready', async () => {
            storage.ready = false;
            await init();
            flows.push(stateNode('a', 'sensor.missing'));

            await vi.advanceTimersByTimeAsync(SIX_HOURS);

            expect(updates).toEqual([]);
        });

        it('logs when saving pruned hidden issues fails', async () => {
            storage.hidden = ['deleted'];
            await init();
            const error = new Error('save failed');
            storage.saveIssues = () => Promise.reject(error);

            await vi.advanceTimersByTimeAsync(SIX_HOURS);

            expect(logError).toHaveBeenCalledWith(error);
        });
    });

    describe('published list', () => {
        const published = (hidden: boolean) => [
            {
                nodeId: 'a',
                issues: [
                    {
                        type: 'stateId',
                        message:
                            'home-assistant.service.issue.entity_not_found:{"entity_id":"sensor.gone"}',
                        hidden,
                    },
                    {
                        type: 'outdatedLocked',
                        message: 'home-assistant.service.issue.outdated_locked',
                        hidden,
                    },
                ],
                notices: [],
            },
        ];

        beforeEach(async () => {
            flows[0] = { id: 'tab1', type: 'tab', locked: true };
            flows.push(stateNode('a', 'sensor.gone', { version: 0 }));
        });

        it('has one entry per node, with each issue and its type', async () => {
            await init();
            fullDeploy();

            expect(updates).toEqual(published(false));
        });

        it('has every issue hidden on a node an older release hid', async () => {
            storage.hidden = ['a'];
            await init();
            fullDeploy();

            expect(updates).toEqual(published(true));
        });
    });

    describe('hidden issues', () => {
        const flags = () =>
            updates?.flatMap((node) =>
                node.issues.map(({ type, hidden }) => [type, hidden]),
            );

        // a stateId issue, and an outdatedLocked one while its tab is locked
        const lockTab = () => {
            flows[0] = { id: 'tab1', type: 'tab', locked: true };
        };

        beforeEach(() => {
            flows.push(stateNode('a', 'sensor.gone', { version: 0 }));
        });

        const deployed = async () => {
            await init();
            fullDeploy();
        };

        it('hides one type and leaves the others visible', async () => {
            lockTab();
            await deployed();

            await issueService.setIssueHidden('a', IssueType.StateId, true);

            expect(flags()).toEqual([
                ['stateId', true],
                ['outdatedLocked', false],
            ]);
            expect(storage.hiddenTypes).toEqual({ a: ['stateId'] });
        });

        it('shows a new type on a node with something hidden', async () => {
            await deployed();
            await issueService.setIssueHidden('a', IssueType.StateId, true);

            lockTab();
            fullDeploy();

            expect(flags()).toEqual([
                ['stateId', true],
                ['outdatedLocked', false],
            ]);
        });

        it('shows one type and keeps the rest hidden', async () => {
            lockTab();
            await deployed();
            await issueService.setIssueHidden('a', IssueType.StateId, true);
            await issueService.setIssueHidden(
                'a',
                IssueType.OutdatedLocked,
                true,
            );

            await issueService.setIssueHidden('a', IssueType.StateId, false);

            expect(flags()).toEqual([
                ['stateId', false],
                ['outdatedLocked', true],
            ]);
            expect(storage.hiddenTypes).toEqual({ a: ['outdatedLocked'] });
        });

        it('changes nothing when the state is already set', async () => {
            await deployed();
            const save = vi.spyOn(storage, 'saveIssues');
            const published = updates;

            await issueService.setIssueHidden('a', IssueType.StateId, false);

            expect(save).not.toHaveBeenCalled();
            expect(updates).toBe(published);
        });

        it('hides every current type of a node an older release hid', async () => {
            storage.hidden = ['a'];
            lockTab();
            await deployed();

            expect(flags()).toEqual([
                ['stateId', true],
                ['outdatedLocked', true],
            ]);

            await issueService.setIssueHidden('a', IssueType.StateId, false);

            expect(flags()).toEqual([
                ['stateId', false],
                ['outdatedLocked', true],
            ]);
            expect(storage.hidden).toEqual([]);
            expect(storage.hiddenTypes.a.sort()).toEqual(
                Object.values(IssueType)
                    .filter((type) => type !== IssueType.StateId)
                    .sort(),
            );
        });

        it('keeps stored types it does not know', async () => {
            storage.hiddenTypes = { a: ['later'] };
            await deployed();

            expect(flags()).toEqual([['stateId', false]]);
            await issueService.setIssueHidden('a', IssueType.StateId, true);

            expect(storage.hiddenTypes).toEqual({ a: ['later', 'stateId'] });
        });

        it('forgets every hidden type of a node that is deleted', async () => {
            storage.hiddenTypes = { a: ['stateId'], gone: ['tagId', 'areaId'] };
            await deployed();

            await vi.waitFor(() =>
                expect(storage.hiddenTypes).toEqual({ a: ['stateId'] }),
            );
        });

        it('rolls back a hide when saving fails', async () => {
            await deployed();
            const error = new Error('save failed');
            storage.saveIssues = () => Promise.reject(error);
            const hide = () =>
                issueService.setIssueHidden('a', IssueType.StateId, true);

            await expect(hide()).rejects.toBe(error);
            // Not taken as set, so it is saved again
            await expect(hide()).rejects.toBe(error);
            fullDeploy();
            expect(flags()).toEqual([['stateId', false]]);

            // a failed save doesn't block later changes
            storage.saveIssues = () => Promise.resolve();
            await hide();
            expect(flags()).toEqual([['stateId', true]]);
        });

        it('rolls back a show when saving fails', async () => {
            storage.hiddenTypes = { a: ['stateId'] };
            await deployed();
            storage.saveIssues = () => Promise.reject(new Error('save failed'));

            await expect(
                issueService.setIssueHidden('a', IssueType.StateId, false),
            ).rejects.toThrow('save failed');
            fullDeploy();

            expect(flags()).toEqual([['stateId', true]]);
        });
    });

    describe('update handlers', () => {
        it('adds and removes handlers', async () => {
            flows.push(stateNode('a', 'sensor.missing'));
            await init();
            const handler = vi.fn();

            issueService.addUpdateHandler(handler);
            fullDeploy();
            expect(handler).toHaveBeenCalledTimes(1);

            issueService.removeUpdateHandler(handler);
            issueService.removeUpdateHandler(handler);
            fullDeploy();
            expect(handler).toHaveBeenCalledTimes(1);
        });
    });

    describe('outdated nodes on locked flows', () => {
        const MESSAGE = 'home-assistant.service.issue.outdated_locked';
        const action = (id: string, extra = {}) => ({
            id,
            type: 'api-call-service',
            z: 'tab1',
            server: 'srv1',
            version: 0,
            ...extra,
        });
        const lock = (locked: boolean) => {
            flows[0] = { id: 'tab1', type: 'tab', locked };
        };
        const messagesOf = (id: string) =>
            updates
                ?.find((u) => u.nodeId === id)
                ?.issues.map(({ message }) => message) ?? [];

        beforeEach(async () => {
            lock(true);
            await init();
        });

        it('reports each of them, and no other node', () => {
            flows.push(
                action('old'),
                action('current', { version: 99 }),
                action('unlocked', { z: 'tab2' }),
                { id: 'retired', type: 'ha-entity', version: 99, z: 'tab1' },
                // the editor takes its version from the node's defaults
                { id: 'config', type: 'ha-entity-config', z: 'tab1' },
            );
            fullDeploy();

            expect(issueIds()).toEqual(['old', 'retired']);
            expect(messagesOf('old')).toContain(MESSAGE);
        });

        it('reports them before the server has its data', () => {
            websocket.isAllRegistriesLoaded = false;
            flows.push(action('old'), action('no-server', { server: '' }));
            fullDeploy();

            expect(issueIds()).toEqual(['no-server', 'old']);
        });

        it('keeps the other issues of such a node', () => {
            flows.push(stateNode('a', 'sensor.gone', { version: 0 }));
            fullDeploy();

            expect(messagesOf('a')).toHaveLength(2);
        });

        it('follows a deploy that only locks or unlocks the flow', () => {
            flows.push(action('old'));
            lock(false);
            fullDeploy();
            expect(messagesOf('old')).not.toContain(MESSAGE);

            lock(true);
            partialDeploy({});
            expect(messagesOf('old')).toContain(MESSAGE);

            lock(false);
            partialDeploy({});
            expect(messagesOf('old')).not.toContain(MESSAGE);
        });

        it('drops the issue on a full deploy that unlocks the flow', () => {
            flows.push(action('old'));
            fullDeploy();

            lock(false);
            fullDeploy();

            expect(issueIds()).toEqual([]);
        });

        it('drops the issue of a node that gets disabled', () => {
            flows.push(action('old'));
            fullDeploy();

            flows[1] = action('old', { d: true });
            partialDeploy({ changed: ['old'] });

            expect(issueIds()).toEqual([]);
        });

        it('drops the issue before the server has its data', () => {
            websocket.isAllRegistriesLoaded = false;
            flows.push(action('old'));
            partialDeploy({ added: ['old'] });

            flows[1] = action('old', { version: 99 });
            partialDeploy({ changed: ['old'] });

            expect(issueIds()).toEqual([]);
        });
    });

    describe('upgrade notices', () => {
        // Before the version that adds the notice
        const eventsAll = (id: string, extra = {}) => ({
            id,
            type: 'server-events',
            version: 3,
            z: 'tab1',
            server: 'srv1',
            eventType: '',
            ...extra,
        });
        const noticesOf = (id: string) =>
            updates?.find((u) => u.nodeId === id)?.notices.map((n) => n.id) ??
            [];
        const notices = async () =>
            (await import('../../../../../src/common/services/UpgradeNotices'))
                .default;

        it('lists the affected nodes of a deploy, and no others', async () => {
            flows.push(
                eventsAll('affected'),
                eventsAll('one-type', { eventType: 'state_changed' }),
                eventsAll('new', { version: 4, upgradeNotices: [] }),
                eventsAll('disabled', { d: true }),
            );
            await init();

            fullDeploy();

            expect(issueIds()).toEqual(['affected']);
            expect(updates![0]).toEqual({
                nodeId: 'affected',
                issues: [],
                notices: [
                    {
                        id: 'client-events',
                        message:
                            'home-assistant.service.upgrade_notice.client-events',
                    },
                ],
            });
        });

        it('keeps a dismissed notice dismissed over a deploy and restart', async () => {
            flows.push(eventsAll('a'), eventsAll('b'));
            await init();
            fullDeploy();

            await issueService.dismissNotice('a', 'client-events');
            expect(issueIds()).toEqual(['b']);

            fullDeploy();
            expect(issueIds()).toEqual(['b']);

            updates = undefined;
            await load();
            await init();
            fullDeploy();
            expect(issueIds()).toEqual(['b']);
        });

        it("leaves the node's other issues", async () => {
            flows.push({
                ...stateNode('a', 'sensor.missing'),
                version: 5,
                upgradeNotices: ['conditions'],
            });
            await init();
            fullDeploy();

            await issueService.dismissNotice('a', 'conditions');

            expect(updates![0].issues).toHaveLength(1);
            expect(updates![0].notices).toEqual([]);
        });

        it('keeps an old input over a restart, until dismissed, and lists it again when it comes back', async () => {
            flows.push(eventsAll('a', { eventType: 'x' }));
            await init();
            fullDeploy();
            const record = async () =>
                (await notices()).recordInput(
                    { id: 'instance', _alias: 'a' } as any,
                    'input-action-domain-service',
                );

            await record();
            expect(noticesOf('a')).toEqual(['input-action-domain-service']);

            fullDeploy();
            updates = undefined;
            await load();
            await init();
            fullDeploy();
            expect(noticesOf('a')).toEqual(['input-action-domain-service']);

            await issueService.dismissNotice(
                'a',
                'input-action-domain-service',
            );
            expect(noticesOf('a')).toEqual([]);

            await record();
            expect(noticesOf('a')).toEqual(['input-action-domain-service']);
        });

        it('keeps an old input over the periodic check', async () => {
            vi.useFakeTimers();
            flows.push(eventsAll('a', { eventType: 'x' }));
            await init();
            fullDeploy();
            await (
                await notices()
            ).recordInput({ id: 'a' } as any, 'input-action-entity-id-target');

            await vi.advanceTimersByTimeAsync(SIX_HOURS);

            expect(noticesOf('a')).toEqual(['input-action-entity-id-target']);
            expect(storage.notices.inputs).toEqual({
                a: ['input-action-entity-id-target'],
            });
        });

        it('saves an input once when it arrives twice at once', async () => {
            await init();
            const { default: storageService } =
                await import('../../../../../src/common/services/StorageService');
            const update = vi
                .spyOn(storageService, 'updateNotices')
                .mockImplementation(async (change) => {
                    await Promise.resolve();
                    change(storage.notices);
                });
            const service = await notices();
            const record = () =>
                service.recordInput(
                    { id: 'a' } as any,
                    'input-wait-until-entity',
                );

            await Promise.all([record(), record()]);

            expect(storage.notices.inputs).toEqual({
                a: ['input-wait-until-entity'],
            });
            update.mockRestore();
        });

        it('keeps the other old inputs of a node, and dismisses once', async () => {
            storage.notices.inputs = {
                a: ['input-wait-until-entity', 'input-wait-until-comparison'],
            };
            await init();

            await issueService.dismissNotice('a', 'input-wait-until-entity');
            await issueService.dismissNotice('b', 'conditions');
            await issueService.dismissNotice('b', 'conditions');

            expect(storage.notices).toEqual({
                inputs: { a: ['input-wait-until-comparison'] },
                dismissed: { b: ['conditions'] },
            });
        });

        it('logs when an old input cannot be saved', async () => {
            const error = new Error('disk full');
            await init();
            const { default: storageService } =
                await import('../../../../../src/common/services/StorageService');
            const update = vi
                .spyOn(storageService, 'updateNotices')
                .mockRejectedValue(error);

            await (
                await notices()
            ).recordInput({ id: 'a' } as any, 'input-wait-until-entity');

            expect(logError).toHaveBeenCalledWith(error);
            update.mockRestore();
        });

        it('forgets the old inputs of deleted nodes', async () => {
            storage.notices.inputs = { gone: ['input-wait-until-entity'] };
            await init();

            fullDeploy();

            await vi.waitFor(() => expect(storage.notices.inputs).toEqual({}));
        });
    });
});
