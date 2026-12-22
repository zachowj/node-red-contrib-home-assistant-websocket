import { describe, expect, it, vi } from 'vitest';

import { homeAssistantConnections } from '../../../../src/homeAssistant';
import {
    closeAllNodes,
    createServer,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';

setupNodeHarnessGlobals();

describe('server config node', function () {
    it('uses the Home Assistant client for its id and migrates the config', async function () {
        const { homeAssistant, server } = createServer();

        expect(homeAssistantConnections.get(server.id)).toBe(homeAssistant);
        expect(server.config.version).toBeGreaterThan(0);

        await closeAllNodes();
    });

    it('closes the client and clears the global context when it closes', async function () {
        const { homeAssistant, server } = createServer();
        const close = vi.spyOn(homeAssistant, 'close').mockResolvedValue();

        await closeAllNodes();

        expect(close).toHaveBeenCalledOnce();
        expect(homeAssistantConnections.has(server.id)).toBe(false);
        expect(server.context().global.set).toHaveBeenCalledWith(
            'homeassistant',
        );
    });

    it('reports a failure to close the client and still finishes closing', async function () {
        const { homeAssistant, server } = createServer();
        const error = new Error('close failed');
        vi.spyOn(homeAssistant, 'close').mockRejectedValue(error);

        await closeAllNodes();

        expect(server.error).toHaveBeenCalledWith(error);
        expect(server.context().global.set).toHaveBeenCalledWith(
            'homeassistant',
        );
    });
});
