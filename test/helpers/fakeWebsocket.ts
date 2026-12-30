import { mock } from 'vitest-mock-extended';

import WebsocketAPI from '../../src/homeAssistant/Websocket';

/** A mocked WebsocketAPI with the values code reads without calling anything */
export function fakeWebsocket(values: Partial<WebsocketAPI> = {}) {
    return mock<WebsocketAPI>({ integrationFeatures: [], ...values } as any);
}
