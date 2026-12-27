import type { HassEntityStates } from 'home-assistant-js-websocket';

import type Websocket from '../../src/homeAssistant/Websocket';

export function replaceStates(
    websocket: Websocket,
    states: HassEntityStates,
): void {
    websocket.onEntityStates(new Map(Object.entries(states)), {
        replace: true,
        changed: new Map(),
    });
}
