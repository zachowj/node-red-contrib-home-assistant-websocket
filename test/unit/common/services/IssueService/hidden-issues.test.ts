import { EventEmitter } from 'events';
import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import issueService, {
    IssueUpdate,
} from '../../../../../src/common/services/IssueService';
import { setRED } from '../../../../../src/globals';
import { homeAssistantConnections } from '../../../../../src/homeAssistant';

const storage = vi.hoisted(() => ({ hidden: [] as string[] }));

vi.mock('../../../../../src/common/services/StorageService', () => ({
    default: {
        getIssues: () => storage.hidden,
        getNotices: () => ({ dismissed: {}, inputs: {} }),
        saveIssues: (ids: string[]) => {
            storage.hidden = ids;
            return Promise.resolve();
        },
        whenReady: () => Promise.resolve(),
        isReady: () => true,
    },
}));

const node = {
    id: 'act1',
    type: 'api-call-service',
    z: 'tab1',
    server: 'srv1',
    action: 'light.turn_on',
    entityId: [],
    deviceId: ['temp-device'],
    areaId: [],
    floorId: [],
    labelId: [],
    data: '',
};
const nodes = [{ id: 'tab1', type: 'tab' }, node];

describe('IssueService hidden issues', () => {
    const redEvents = new EventEmitter();
    const eventBus = new EventEmitter();
    let deviceExists = false;
    let updates: IssueUpdate[] = [];

    const deploy = () =>
        redEvents.emit('flows:started', {
            type: 'full',
            config: { flows: nodes, rev: '1' },
        });

    beforeAll(async () => {
        setRED({
            events: redEvents,
            nodes: {
                getNode: (id: string) => ({ id }),
                eachNode: (cb: any) => nodes.forEach(cb),
            },
            log: { debug: () => {}, error: () => {} },
            _: (k: string) => k,
        } as any);

        homeAssistantConnections.set('srv1', {
            eventBus,
            websocket: {
                isAllRegistriesLoaded: true,
                isStatesLoaded: true,
                getServices: () => ({ light: { turn_on: {} } }),
                getDevice: () =>
                    deviceExists ? { id: 'temp-device' } : undefined,
            },
        } as any);

        issueService.init((issues) => {
            updates = issues;
        });
        // let the stored hidden issues load
        await Promise.resolve();
    });

    beforeEach(() => {
        deviceExists = false;
    });

    afterAll(() => {
        homeAssistantConnections.delete('srv1');
    });

    it('stays hidden when the issue resolves and comes back', async () => {
        deploy();
        await issueService.toggleIssueHiddenStatus('act1');

        deviceExists = true;
        eventBus.emit('devices_updated', []);
        expect(updates).toEqual([]);

        deviceExists = false;
        deploy();
        expect(updates).toMatchObject([
            { nodeId: 'act1', issues: [{ hidden: true }] },
        ]);
    });

    it('forgets deleted nodes when flows start', async () => {
        await issueService.toggleIssueHiddenStatus('deleted-node');
        expect(storage.hidden).toEqual(['act1', 'deleted-node']);

        deploy();

        await vi.waitFor(() => expect(storage.hidden).toEqual(['act1']));
    });
});
