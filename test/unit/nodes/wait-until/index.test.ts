import { afterEach, describe, expect, it, vi } from 'vitest';

import { RED } from '../../../../src/globals';
import waitUntilNode from '../../../../src/nodes/wait-until';
import {
    buildNode,
    closeAllNodes,
    createServer,
    fixtureConfig,
    SERVER_ID,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';

setupNodeHarnessGlobals();

const STATE_CHANGED = 'ha_events:state_changed';

function config(overrides: Record<string, any> = {}) {
    return fixtureConfig('wait-until', 'wait-until-default', {
        server: SERVER_ID,
        blockInputOverrides: false,
        timeout: '0',
        // These tests seed no entity state; they only check listener routing.
        checkCurrentState: false,
        ...overrides,
    });
}

async function waitFor(payload: Record<string, any>) {
    const { eventBus } = createServer();
    const node = buildNode(waitUntilNode, config());
    node.emit('input', { payload });
    await new Promise((resolve) => setImmediate(resolve));

    return {
        node,
        entityListeners: (entityId: string) =>
            eventBus.listenerCount(`${STATE_CHANGED}:${entityId}`),
        allListeners: () => eventBus.listenerCount(STATE_CHANGED),
    };
}

afterEach(async () => {
    await closeAllNodes();
});

describe('wait-until node input', function () {
    it('shows the translated error status for a negative payload timeout', async function () {
        createServer();
        const node = buildNode(waitUntilNode, config());
        node.emit('input', {
            payload: { entity_id: 'light.kitchen', timeout: -1 },
        });
        await new Promise((resolve) => setImmediate(resolve));

        expect(node.status).toHaveBeenCalledWith(
            expect.objectContaining({
                text: expect.stringMatching(/^error\b/),
            }),
        );
    });

    it('shows the translated error status for a negative JSONata timeout', async function () {
        createServer();
        const prepare = vi.fn(() => ({ assign: vi.fn() }));
        const evaluate = vi.fn((_expression, _message, callback) =>
            callback(null, -1),
        );
        const previousPrepare = RED.util.prepareJSONataExpression;
        const previousEvaluate = RED.util.evaluateJSONataExpression;
        RED.util.prepareJSONataExpression = prepare as never;
        RED.util.evaluateJSONataExpression = evaluate as never;
        try {
            const node = buildNode(
                waitUntilNode,
                config({ timeout: '$timeout', timeoutType: 'jsonata' }),
            );
            node.emit('input', { payload: { entity_id: 'light.kitchen' } });
            await new Promise((resolve) => setImmediate(resolve));

            expect(node.status).toHaveBeenCalledWith(
                expect.objectContaining({
                    text: expect.stringMatching(/^error\b/),
                }),
            );
        } finally {
            RED.util.prepareJSONataExpression = previousPrepare;
            RED.util.evaluateJSONataExpression = previousEvaluate;
        }
    });

    it.each([['entity_id'], ['entityId']])(
        'waits for the entity in payload.%s',
        async function (key) {
            const { entityListeners, allListeners } = await waitFor({
                [key]: 'light.kitchen',
            });

            expect(entityListeners('light.kitchen')).toBe(1);
            expect(entityListeners('sensor.kitchen_temperature')).toBe(0);
            expect(allListeners()).toBe(0);
        },
    );

    it('waits for each entity in a list', async function () {
        const { entityListeners } = await waitFor({
            entityId: ['light.kitchen', 'light.hall'],
            entityIdFilterType: 'list',
        });

        expect(entityListeners('light.kitchen')).toBe(1);
        expect(entityListeners('light.hall')).toBe(1);
    });

    it.each([
        ['substring', 'kitchen'],
        ['regex', '^light\\.'],
    ])(
        'watches every state change for a %s',
        async function (entityIdFilterType, entityId) {
            const { allListeners, entityListeners } = await waitFor({
                entityId,
                entityIdFilterType,
            });

            expect(allListeners()).toBe(1);
            expect(entityListeners('sensor.kitchen_temperature')).toBe(0);
        },
    );

    it.each([
        ['a string', 'light.kitchen'],
        ['an array', ['light.kitchen']],
    ])('accepts payload.entities as %s', async function (_name, entities) {
        const { entityListeners } = await waitFor({ entities });

        expect(entityListeners('light.kitchen')).toBe(1);
    });

    it('fills in the selector lists that payload.entities leaves out', async function () {
        const { allListeners, entityListeners, node } = await waitFor({
            entities: { substring: ['kitchen'] },
        });

        expect(allListeners()).toBe(1);
        expect(entityListeners('sensor.kitchen_temperature')).toBe(0);
        expect(node.error).not.toHaveBeenCalled();
    });

    it('ignores message overrides when input overrides are blocked', async function () {
        const { eventBus } = createServer();
        const node = buildNode(
            waitUntilNode,
            config({ blockInputOverrides: true }),
        );
        node.emit('input', { payload: { entityId: 'light.kitchen' } });
        await new Promise((resolve) => setImmediate(resolve));

        expect(eventBus.listenerCount(`${STATE_CHANGED}:light.kitchen`)).toBe(
            0,
        );
        expect(
            eventBus.listenerCount(
                `${STATE_CHANGED}:sensor.kitchen_temperature`,
            ),
        ).toBe(1);
    });
});
