import { EventEmitter } from 'events';
import { describe, expect, it } from 'vitest';
import { mock } from 'vitest-mock-extended';

import InputError from '../../../../src/common/errors/InputError';
import ValueEntityIntegration from '../../../../src/common/integration/ValueEntityIntegration';
import State from '../../../../src/common/State';
import { NO_VERSION } from '../../../../src/const';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import WebsocketAPI from '../../../../src/homeAssistant/Websocket';
import { EntityConfigNode } from '../../../../src/nodes/entity-config';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';

setupControllerTestHarnessGlobals();

function createIntegration(integrationVersion = '4.2.4') {
    const state = mock<State>();
    const entityConfigNode = mock<EntityConfigNode>();
    entityConfigNode.id = 'entity_config_node';
    entityConfigNode.config = {
        server: 'server_1',
    } as EntityConfigNode['config'];
    const websocket = mock<WebsocketAPI>();
    websocket.integrationVersion = integrationVersion;
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: mock<HttpAPI>(),
        eventBus: new EventEmitter(),
    });

    const integration = new ValueEntityIntegration({
        clientEvents: mock(),
        homeAssistant,
        state,
        entityConfigNode,
    });

    return { integration, state, websocket };
}

describe('ValueEntityIntegration', function () {
    it('does not cache a value when Home Assistant rejects the update', async function () {
        const { integration, state, websocket } = createIntegration();
        websocket.send.mockRejectedValue(new Error('Rejected update'));

        await expect(
            integration.updateValue('special / value'),
        ).rejects.toThrow('Rejected update');
        expect(state.setLastPayload).not.toHaveBeenCalled();
    });

    it('does not cache a value when the integration is not loaded', async function () {
        const { integration, state, websocket } = createIntegration(NO_VERSION);

        await expect(integration.updateValue('value')).rejects.toThrow(
            InputError,
        );
        expect(websocket.send).not.toHaveBeenCalled();
        expect(state.setLastPayload).not.toHaveBeenCalled();
    });
});
