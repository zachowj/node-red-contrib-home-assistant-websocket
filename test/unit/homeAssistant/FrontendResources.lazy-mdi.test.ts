// Keep @mdi/js out of this file's imports: the test checks it isn't loaded
// before the first icons request. It relies on Vitest isolating each test
// file (the default), so no other file has loaded @mdi/js already.
import { EventEmitter } from 'events';
import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';

import FrontendResources from '../../../src/homeAssistant/FrontendResources';
import { fakeWebsocket } from '../../helpers/fakeWebsocket';

const require = createRequire(import.meta.url);
const mdiPath = require.resolve('@mdi/js');
const isMdiLoaded = () => mdiPath in require.cache;

describe('FrontendResources @mdi/js loading', () => {
    it('loads @mdi/js on the first icons request only', async () => {
        const websocket = fakeWebsocket();
        Object.defineProperty(websocket, 'isConnected', { get: () => true });
        websocket.send.mockResolvedValue({
            resources: { light: { _: { default: 'mdi:lightbulb' } } },
        });
        const resources = new FrontendResources(websocket, new EventEmitter());

        await resources.getTranslations('device_automation', 'en');
        expect(isMdiLoaded()).toBe(false);

        const icons = await resources.getIcons('entity_component');
        expect(isMdiLoaded()).toBe(true);
        expect(icons.light).toEqual({
            _: { default: expect.stringMatching(/^M/) },
        });
    });
});
