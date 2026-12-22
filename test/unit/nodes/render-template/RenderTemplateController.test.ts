import { EventEmitter } from 'events';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import HomeAssistantError from '../../../../src/common/errors/HomeAssistantError';
import NoConnectionError from '../../../../src/common/errors/NoConnectionError';
import InputService from '../../../../src/common/services/InputService';
import Status from '../../../../src/common/status/Status';
import { TypedInputTypes } from '../../../../src/const';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import WebsocketAPI from '../../../../src/homeAssistant/Websocket';
import {
    inputs,
    inputSchema,
    RenderTemplateNode,
    RenderTemplateNodeProperties,
} from '../../../../src/nodes/render-template';
import RenderTemplateController from '../../../../src/nodes/render-template/RenderTemplateController';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';
import { sendInput } from '../../../helpers/controllerTestUtils';

setupControllerTestHarnessGlobals();

const TEMPLATE = '{{ states("sun.sun") }}';

function setup(config: Partial<RenderTemplateNodeProperties> = {}) {
    const flow = new Map<string, unknown>();
    const global = new Map<string, unknown>();
    const store = (map: Map<string, unknown>) => ({
        get: (key: string) => map.get(key),
        set: (key: string, value: unknown) => map.set(key, value),
    });
    const node = Object.assign(new EventEmitter(), {
        id: 'render_template',
        config: {
            template: TEMPLATE,
            resultsLocation: 'payload',
            resultsLocationType: TypedInputTypes.Message,
            templateLocation: 'template',
            templateLocationType: TypedInputTypes.Message,
            ...config,
        },
        context: () => ({ flow: store(flow), global: store(global) }),
        debug: vi.fn(),
    }) as unknown as RenderTemplateNode;

    const websocket = mock<WebsocketAPI>({ isConnected: true });
    const http = mock<HttpAPI>();
    http.renderTemplate.mockResolvedValue('above_horizon');
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: http,
        eventBus: new EventEmitter(),
    });
    const status = mock<Status>();

    // eslint-disable-next-line no-new
    new RenderTemplateController({
        inputService: new InputService<RenderTemplateNodeProperties>({
            inputs,
            nodeConfig: node.config,
            schema: inputSchema,
        }),
        node,
        status,
        ...createControllerDependencies(node, homeAssistant),
    });

    return { node, http, websocket, status, flow, global };
}

describe('RenderTemplateController', function () {
    let harness: ReturnType<typeof setup>;

    beforeEach(function () {
        harness = setup();
    });

    it('renders the configured template and sends the result in the message', async function () {
        const { send, done } = await sendInput(harness.node as any, {
            payload: 'in',
        });

        expect(harness.http.renderTemplate).toHaveBeenCalledWith(TEMPLATE);
        expect(send).toHaveBeenCalledWith({
            payload: 'above_horizon',
            template: TEMPLATE,
        });
        expect(done).toHaveBeenCalledWith();
        expect(harness.status.setSending).toHaveBeenCalledWith(
            'api-render-template.status.requesting',
        );
        expect(harness.status.setSuccess).toHaveBeenCalled();
    });

    it('renders a template from the message instead of the config', async function () {
        const { send } = await sendInput(harness.node as any, {
            template: '{{ 1 + 1 }}',
        });

        expect(harness.http.renderTemplate).toHaveBeenCalledWith('{{ 1 + 1 }}');
        expect(send).toHaveBeenCalledWith(
            expect.objectContaining({
                payload: 'above_horizon',
                template: '{{ 1 + 1 }}',
            }),
        );
    });

    it('leaves the template out of the message when its location is none', async function () {
        harness = setup({ templateLocationType: TypedInputTypes.None });

        const { send } = await sendInput(harness.node as any, {});

        expect(send).toHaveBeenCalledWith({ payload: 'above_horizon' });
    });

    it.each([
        ['flow', TypedInputTypes.Flow],
        ['global', TypedInputTypes.Global],
    ] as const)(
        'stores the result and template in %s context',
        async function (location, type) {
            harness = setup({
                resultsLocation: 'result',
                resultsLocationType: type,
                templateLocation: 'tpl',
                templateLocationType: type,
            });

            const { send } = await sendInput(harness.node as any, {
                payload: 'in',
            });

            expect(harness[location].get('result')).toBe('above_horizon');
            expect(harness[location].get('tpl')).toBe(TEMPLATE);
            expect(send).toHaveBeenCalledWith({ payload: 'in' });
        },
    );

    it('reports a template error from Home Assistant and sends nothing', async function () {
        harness.http.renderTemplate.mockRejectedValue(
            new HomeAssistantError({
                code: 'template_error',
                message: "UndefinedError: 'foo' is undefined",
            }),
        );

        const { send, done } = await sendInput(harness.node as any, {});

        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledWith(expect.any(HomeAssistantError));
        expect(done.mock.calls[0][0].message).toContain("'foo' is undefined");
        expect(harness.status.setFailed).toHaveBeenCalled();
        expect(harness.status.setSuccess).not.toHaveBeenCalled();
    });

    it('rejects an empty template from the message', async function () {
        const { send, done } = await sendInput(harness.node as any, {
            template: '',
        });

        expect(harness.http.renderTemplate).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledWith(expect.any(Error));
    });

    it('fails without calling Home Assistant when not connected', async function () {
        Object.assign(harness.websocket, { isConnected: false });

        const { send, done } = await sendInput(harness.node as any, {});

        expect(harness.http.renderTemplate).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledWith(expect.any(NoConnectionError));
    });
});
