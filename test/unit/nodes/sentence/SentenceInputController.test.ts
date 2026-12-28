import { EventEmitter } from 'events';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import InputError from '../../../../src/common/errors/InputError';
import NoConnectionError from '../../../../src/common/errors/NoConnectionError';
import { MessageType } from '../../../../src/common/integration/Integration';
import InputService from '../../../../src/common/services/InputService';
import Status from '../../../../src/common/status/Status';
import { TypedInputTypes } from '../../../../src/const';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import WebsocketAPI from '../../../../src/homeAssistant/Websocket';
import {
    inputs,
    inputSchema,
    SentenceNode,
    SentenceNodeProperties,
} from '../../../../src/nodes/sentence';
import SentenceInputController from '../../../../src/nodes/sentence/SentenceInputController';
import SentenceIntegration from '../../../../src/nodes/sentence/SentenceIntegration';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';
import { sendInput } from '../../../helpers/controllerTestUtils';

setupControllerTestHarnessGlobals();

function setup(config: Partial<SentenceNodeProperties> = {}) {
    const node = Object.assign(new EventEmitter(), {
        id: 'sentence_response',
        config: {
            response: 'payload',
            responseType: TypedInputTypes.Message,
            outputProperties: [],
            ...config,
        },
        context: () => ({}),
        debug: vi.fn(),
    }) as unknown as SentenceNode;

    const websocket = mock<WebsocketAPI>({ isConnected: true });
    websocket.send.mockResolvedValue(undefined as never);
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: mock<HttpAPI>(),
        eventBus: new EventEmitter(),
    });
    const integration = mock<SentenceIntegration>({
        isConnected: true,
        isIntegrationLoaded: true,
    });
    const status = mock<Status>();

    // eslint-disable-next-line no-new
    new SentenceInputController({
        inputService: new InputService<SentenceNodeProperties>({
            inputs,
            nodeConfig: node.config,
            schema: inputSchema,
        }),
        integration,
        node,
        status,
        ...createControllerDependencies(node, homeAssistant),
    });

    return { node, websocket, integration, status };
}

describe('SentenceInputController', function () {
    let harness: ReturnType<typeof setup>;

    beforeEach(function () {
        harness = setup();
    });

    it('sends the configured response to Home Assistant and passes the message on', async function () {
        const message = {
            payload: 'The lights are on',
            _sentence_response_id: 7,
        };

        const { send, done } = await sendInput(harness.node as any, message);

        expect(harness.websocket.send).toHaveBeenCalledWith({
            type: MessageType.SentenceResponse,
            response: 'The lights are on',
            response_id: 7,
        });
        expect(send).toHaveBeenCalledWith(message);
        expect(done).toHaveBeenCalledWith();
        expect(harness.status.setSending).toHaveBeenCalled();
        expect(harness.status.setSuccess).toHaveBeenCalled();
    });

    it('uses a fixed response from the config', async function () {
        harness = setup({
            response: 'Done',
            responseType: TypedInputTypes.String,
        });

        await sendInput(harness.node as any, { _sentence_response_id: 1 });

        expect(harness.websocket.send).toHaveBeenCalledWith(
            expect.objectContaining({ response: 'Done', response_id: 1 }),
        );
    });

    it('uses a response from the message without evaluating it', async function () {
        await sendInput(harness.node as any, {
            payload: { response: 'flow.answer', responseType: 'flow' },
            _sentence_response_id: 2,
        });

        expect(harness.websocket.send).toHaveBeenCalledWith(
            expect.objectContaining({
                response: 'flow.answer',
                response_id: 2,
            }),
        );
    });

    it('sets the output properties before sending the message on', async function () {
        harness = setup({
            outputProperties: [
                {
                    property: 'topic',
                    propertyType: 'msg',
                    value: 'answered',
                    valueType: TypedInputTypes.String,
                },
            ] as SentenceNodeProperties['outputProperties'],
        });

        const { send } = await sendInput(harness.node as any, {
            payload: 'ok',
            _sentence_response_id: 3,
        });

        expect(send).toHaveBeenCalledWith(
            expect.objectContaining({ payload: 'ok', topic: 'answered' }),
        );
    });

    it('rejects a message without a response id', async function () {
        const { send, done } = await sendInput(harness.node as any, {
            payload: 'ok',
        });

        expect(harness.websocket.send).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
        expect(done.mock.calls[0][0].message).toContain(
            'ha-sentence.error.missing_response_id',
        );
    });

    it('fails without sending when not connected', async function () {
        Object.assign(harness.integration, { isConnected: false });

        const { send, done } = await sendInput(harness.node as any, {
            payload: 'ok',
            _sentence_response_id: 4,
        });

        expect(harness.websocket.send).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledWith(expect.any(NoConnectionError));
    });

    it('fails without sending when the integration never loads', async function () {
        Object.assign(harness.integration, { isIntegrationLoaded: false });
        harness.integration.waitForIntegration.mockResolvedValue(false);

        const { send, done } = await sendInput(harness.node as any, {
            payload: 'ok',
            _sentence_response_id: 5,
        });

        expect(harness.integration.waitForIntegration).toHaveBeenCalled();
        expect(harness.websocket.send).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledWith(expect.any(InputError));
        expect(done.mock.calls[0][0].message).toBe('Integration not loaded');
    });

    it('reports an error from Home Assistant and sends nothing', async function () {
        harness.websocket.send.mockRejectedValue({
            code: 'not_found',
            message: 'Response id not found',
        });

        const { send, done } = await sendInput(harness.node as any, {
            payload: 'ok',
            _sentence_response_id: 6,
        });

        expect(send).not.toHaveBeenCalled();
        expect(done.mock.calls[0][0].message).toContain(
            'Response id not found',
        );
        expect(harness.status.setFailed).toHaveBeenCalled();
    });
});
