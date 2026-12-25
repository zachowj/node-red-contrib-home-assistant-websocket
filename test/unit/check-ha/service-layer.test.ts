import { describe, expect, it, vi } from 'vitest';

import { SAMPLE_VALUES } from '../../../scripts/check-ha/samples';
import {
    configuration,
    runServiceLayer,
} from '../../../scripts/check-ha/service-layer';

type Message = { type: string; domain?: string; service?: string };

/** A Home Assistant with `services`, answering a call with `answer`. */
function instance(
    services: Record<string, Record<string, object>>,
    answer: (message: Message) => unknown = () => undefined,
) {
    const calls: Message[] = [];
    return {
        calls,
        sendMessagePromise: async <T>(message: Message): Promise<T> => {
            if (message.type === 'get_services') return services as T;
            calls.push(message);
            const error = answer(message);
            if (error) throw error;
            return undefined as T;
        },
    };
}

const flag = { fields: { flag: { selector: { boolean: {} } } } };

describe('runServiceLayer', () => {
    it('calls every registered action, once per optional field on top', async () => {
        const connection = instance(
            { light: { turn_on: flag }, demo: { randomize: {} } },
            ({ service }) =>
                service === 'randomize'
                    ? { code: 'invalid_format', message: 'nope' }
                    : undefined,
        );

        const { results } = await runServiceLayer(
            connection,
            {},
            SAMPLE_VALUES,
        );

        expect(results).toEqual([
            {
                layer: 'service',
                action: 'demo.randomize',
                data: {},
                status: 'rejected',
                message: 'nope',
            },
            {
                layer: 'service',
                action: 'light.turn_on',
                data: {},
                status: 'accepted',
            },
            {
                layer: 'service',
                action: 'light.turn_on',
                field: 'flag',
                data: { flag: false },
                status: 'accepted',
            },
        ]);
    });

    it('lists the shipped actions it did not reach', async () => {
        const connection = instance({ light: { turn_on: {} } });

        const { unreached } = await runServiceLayer(
            connection,
            { light: { turn_on: {}, toggle: {} }, nest: { set_fan_timer: {} } },
            SAMPLE_VALUES,
        );

        expect(unreached).toEqual([
            { action: 'light.toggle', reason: 'not registered' },
            { action: 'nest.set_fan_timer', reason: 'not registered' },
        ]);
    });

    it('leaves alone the actions that stop Home Assistant', async () => {
        const connection = instance({
            homeassistant: { restart: {}, stop: {} },
        });

        const { unreached } = await runServiceLayer(
            connection,
            {},
            SAMPLE_VALUES,
        );

        expect(connection.calls).toEqual([]);
        expect(unreached).toEqual([
            {
                action: 'homeassistant.restart',
                reason: 'would stop Home Assistant',
            },
            {
                action: 'homeassistant.stop',
                reason: 'would stop Home Assistant',
            },
        ]);
    });

    it('leaves alone the actions that walk its whole memory', async () => {
        const connection = instance({
            profiler: { dump_log_objects: {}, memory: {}, lru_stats: {} },
        });

        const { unreached } = await runServiceLayer(
            connection,
            {},
            SAMPLE_VALUES,
        );

        expect(connection.calls).toMatchObject([{ service: 'lru_stats' }]);
        expect(unreached).toEqual([
            {
                action: 'profiler.dump_log_objects',
                reason: 'would exhaust the machine',
            },
            {
                action: 'profiler.memory',
                reason: 'would exhaust the machine',
            },
        ]);
    });

    it('lists an action it could not call for want of a required field', async () => {
        const connection = instance({
            demo: {
                run: {
                    fields: {
                        rule: { required: true, selector: { trigger: {} } },
                    },
                },
            },
        });

        const { unreached } = await runServiceLayer(
            connection,
            {},
            SAMPLE_VALUES,
        );

        expect(connection.calls).toEqual([]);
        expect(unreached).toEqual([
            { action: 'demo.run', reason: 'required field not filled' },
        ]);
    });

    it('says which variant of a value a call sent', async () => {
        const connection = instance({
            demo: { play: { fields: { clip: { selector: { media: {} } } } } },
        });

        const { results } = await runServiceLayer(
            connection,
            {},
            SAMPLE_VALUES,
        );

        expect(results[2]).toMatchObject({
            field: 'clip',
            variant: 'id-only',
        });
    });

    it('does not count a call to an action that has gone as checked', async () => {
        const connection = instance({ light: { turn_on: flag } }, () => ({
            code: 'not_found',
            message: 'Service not found',
        }));

        const { results, unreached } = await runServiceLayer(
            connection,
            {},
            SAMPLE_VALUES,
        );

        expect(results).toEqual([]);
        expect(unreached).toEqual([
            { action: 'light.turn_on', reason: 'gone when called' },
        ]);
    });
});

describe('a call that gets no answer', () => {
    const never = new Promise<never>(() => {});

    async function run(ping: () => Promise<unknown>) {
        vi.useFakeTimers();
        const running = runServiceLayer(
            {
                sendMessagePromise: <T>({ type }: Message) => {
                    if (type === 'get_services') {
                        return Promise.resolve({
                            demo: { slow: {} },
                        } as T);
                    }
                    return (type === 'ping' ? ping() : never) as Promise<T>;
                },
            },
            {},
            SAMPLE_VALUES,
        );
        const settled = running.catch((error: Error) => error);
        await vi.advanceTimersByTimeAsync(600_000);
        vi.useRealTimers();
        return settled;
    }

    it('passed the schema, which refuses before the action runs', async () => {
        expect(await run(async () => undefined)).toMatchObject({
            results: [
                {
                    action: 'demo.slow',
                    status: 'errored',
                    message: 'no answer in 10 s',
                },
            ],
        });
    });

    it('fails the run when Home Assistant no longer answers', async () => {
        expect(await run(() => never)).toEqual(
            new Error('Home Assistant stopped answering after demo.slow'),
        );
    });
});

describe('configuration', () => {
    it('adds every domain the file does not already name', () => {
        const base = 'demo:\nsensor:\n  - platform: min_max\n';

        expect(configuration(base, ['timer', 'sensor', 'demo'])).toBe(
            `${base}timer:\n`,
        );
    });
});
