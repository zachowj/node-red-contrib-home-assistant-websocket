import { beforeAll, describe, expect, it } from 'vitest';

import BidirectionalEntityIntegration from '../../../../src/common/integration/BidirectionalEntityIntegration';
import InputEntityIntegration from '../../../../src/common/integration/InputEntityIntegration';
import SensorEntityIntegration from '../../../../src/common/integration/SensorEntityIntegration';
import {
    createSetup,
    flush,
    kinds,
    setupGlobals,
} from '../../../helpers/integrationHarness';

const [sensor, exposedSwitch, input] = kinds;

const SHAPES = [
    { shape: 'at the root', features: [] as string[] },
    { shape: 'in values', features: ['values'] },
];

/** A state and attributes where the integration with these features reads them */
const shaped = (features: string[], value: Record<string, unknown>) =>
    features.includes('values') ? { values: value } : value;

const base = { server_id: 'server_1', node_id: 'node_id' };

beforeAll(setupGlobals);

describe.each(SHAPES)('entity values sent $shape', ({ features }) => {
    it('sends a sensor update', async () => {
        const { integration, websocket } = createSetup(sensor);
        websocket.integrationFeatures = features;

        const returned = await (
            integration as SensorEntityIntegration
        ).updateStateAndAttributes(23, { room: 'office' }, false);

        expect(websocket.send).toHaveBeenCalledExactlyOnceWith({
            type: 'nodered/entity',
            ...base,
            available: false,
            ...shaped(features, {
                state: 23,
                attributes: { room: 'office' },
            }),
        });
        // The node's message doesn't change shape
        expect(returned).toMatchObject({
            state: 23,
            attributes: { room: 'office' },
        });
    });

    it('sends a sensor discovery', async () => {
        const { integration, state, websocket } = createSetup({
            ...sensor,
        });
        websocket.integrationFeatures = features;
        state.getLastPayload.mockReturnValue({
            state: 23,
            attributes: { room: 'office' },
            available: false,
        });

        integration.init();
        await flush();

        expect(websocket.send.mock.calls[0][0]).toStrictEqual(
            expect.objectContaining({
                type: 'nodered/discovery',
                available: false,
                ...shaped(features, {
                    state: 23,
                    attributes: { room: 'office' },
                }),
            }),
        );
        const sent = websocket.send.mock.calls[0][0];
        expect('state' in sent).toBe(!features.length);
        expect('values' in sent).toBe(!!features.length);
    });

    it('drops a rejected saved state and keeps the rest', async () => {
        const { integration, state, websocket } = createSetup(sensor);
        websocket.integrationFeatures = features;
        state.getLastPayload.mockReturnValue({
            state: 'bad',
            attributes: { room: 'office' },
        });
        websocket.send.mockRejectedValueOnce({
            code: 'invalid_format',
            message: 'rejected',
        });
        websocket.send.mockResolvedValueOnce(undefined as never);

        integration.init();
        await flush();

        expect(websocket.send).toHaveBeenCalledTimes(2);
        const retry = websocket.send.mock.calls[1][0];
        expect(retry).toMatchObject(
            shaped(features, { attributes: { room: 'office' } }),
        );
        expect(JSON.stringify(retry)).not.toContain('bad');
        expect(state.setLastPayload).toHaveBeenCalledWith({
            attributes: { room: 'office' },
        });
    });

    it('sends the shape for the features of a reload', async () => {
        const setup = createSetup(sensor);
        const { integration, state, websocket } = setup;
        const other = features.length ? [] : ['values'];
        websocket.integrationFeatures = other;
        state.getLastPayload.mockReturnValue({ state: 23 });
        integration.init();
        await flush();
        await setup.reply(0);

        await setup.unload();
        websocket.integrationFeatures = features;
        await setup.load();

        expect(websocket.send.mock.calls.at(-1)![0]).toMatchObject(
            shaped(features, { state: 23 }),
        );
    });

    it('sends the exposed switch in its discovery and updates', async () => {
        const setup = createSetup(exposedSwitch);
        const { integration, state, websocket } = setup;
        websocket.integrationFeatures = features;
        state.isEnabled.mockReturnValue(false);

        integration.init();
        await flush();
        await setup.reply(0);
        await (
            integration as BidirectionalEntityIntegration
        ).updateHomeAssistant(true);

        expect(websocket.subscribeMessage.mock.calls[0][1]).toMatchObject(
            shaped(features, { state: false }),
        );
        expect(websocket.send).toHaveBeenLastCalledWith({
            type: 'nodered/entity',
            ...base,
            ...shaped(features, { state: true }),
        });
    });

    it('sends an input entity value', async () => {
        const setup = createSetup(input);
        const { state, websocket } = setup;
        const integration = setup.integration as InputEntityIntegration;
        websocket.integrationFeatures = features;
        websocket.waitForIntegration.mockResolvedValue(true);
        websocket.send.mockResolvedValue({ version: 3 } as never);

        await integration.updateValue(5, false);
        await integration.updateAvailable(true);

        expect(websocket.send.mock.calls[0][0]).toEqual({
            type: 'nodered/entity',
            ...base,
            available: false,
            ...shaped(features, { state: 5 }),
        });
        expect(websocket.send.mock.calls[1][0]).toStrictEqual({
            type: 'nodered/entity',
            ...base,
            available: true,
        });
        // Stored flat, whatever was sent
        expect(state.setLastPayload).toHaveBeenNthCalledWith(1, {
            state: 5,
            version: 3,
            available: false,
        });
    });
});
