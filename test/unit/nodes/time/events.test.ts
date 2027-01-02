import { afterEach, describe, expect, it } from 'vitest';

import eventsStateNode from '../../../../src/nodes/events-state';
import timeNode from '../../../../src/nodes/time';
import { entity } from '../../../helpers/controllerTestUtils';
import {
    buildNode,
    closeAllNodes,
    createServer,
    fixtureConfig,
    SERVER_ID,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';
import { flush, watching } from '../../../helpers/watchedEntitiesHarness';

setupNodeHarnessGlobals();

const ENTITY_ID = 'sensor.kitchen_temperature';

describe('time node startup', () => {
    afterEach(closeAllNodes);

    it('schedules itself without sending an event to other nodes that watch its entity', async () => {
        createServer({
            [ENTITY_ID]: entity(ENTITY_ID, '2099-01-01T00:00:00Z'),
        });
        const watcher = buildNode(
            eventsStateNode,
            fixtureConfig('events-state', 'events-state-default', {
                server: SERVER_ID,
                ...watching({ entity: [ENTITY_ID] }),
            }),
        );

        const time = buildNode(
            timeNode,
            fixtureConfig('time', 'time-default', {
                server: SERVER_ID,
                entityId: ENTITY_ID,
            }),
        );
        await flush();

        expect(watcher.error).not.toHaveBeenCalled();
        expect(time.error).not.toHaveBeenCalled();
        expect(time.status).toHaveBeenLastCalledWith(
            expect.objectContaining({
                text: expect.stringContaining('Next at'),
            }),
        );
    });
});
