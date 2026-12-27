import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClientEvent } from '../../../src/homeAssistant/Websocket';
import {
    buildExposedNode,
    disabledStatus,
    exposedNodeKinds,
    shownStatus,
} from '../../helpers/exposedNodes';
import {
    closeAllNodes,
    setupNodeHarnessGlobals,
} from '../../helpers/nodeHarness';
import { flush } from '../../helpers/watchedEntitiesHarness';

setupNodeHarnessGlobals();

afterEach(async () => {
    await closeAllNodes();
    vi.restoreAllMocks();
});

const message = { payload: 'from Home Assistant' };

describe.each(exposedNodeKinds)('exposed node: $name', (row) => {
    it('shows "disabled" while its switch is off, then its last status', async function () {
        const { eventBus, node, turnSwitch } = await buildExposedNode(row);
        eventBus.emit(ClientEvent.Running);
        await flush();
        const before = shownStatus(node);

        await turnSwitch(false);
        expect(shownStatus(node)).toEqual(disabledStatus);

        await turnSwitch(true);
        expect(shownStatus(node)).toEqual(before ?? {});
    });

    it('sends a message when Home Assistant triggers it', async function () {
        const { node, trigger } = await buildExposedNode(row);

        await trigger({ output_path: '1', message });

        expect(node.send).toHaveBeenCalledExactlyOnceWith(message);
        expect(shownStatus(node)).toEqual({
            fill: 'green',
            shape: 'dot',
            text: expect.stringMatching(/^triggered/),
        });
    });

    it('ignores a trigger from Home Assistant while its switch is off', async function () {
        const { node, trigger, turnSwitch } = await buildExposedNode(row);
        await turnSwitch(false);

        await trigger({ output_path: '1', message });

        expect(node.send).not.toHaveBeenCalled();
        expect(shownStatus(node)).toEqual(disabledStatus);
    });

    it('runs as not exposed when its entity config is missing', async function () {
        const { eventBus, node, switchNode } = await buildExposedNode(row, {
            exposeAsEntityConfig: 'missing',
        });

        switchNode.emit('automation_triggered', { output_path: '1', message });
        eventBus.emit(ClientEvent.Running);
        await flush();

        expect(node.error).not.toHaveBeenCalled();
        expect(node.send).not.toHaveBeenCalledWith(message);
        expect(shownStatus(node)).not.toEqual(disabledStatus);
    });
});
