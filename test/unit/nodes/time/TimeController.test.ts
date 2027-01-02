import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import JSONataService from '../../../../src/common/services/JSONataService';
import Status from '../../../../src/common/status/Status';
import { TypedInputTypes } from '../../../../src/const';
import { RED } from '../../../../src/globals';
import { TimeNode } from '../../../../src/nodes/time';
import TimeController from '../../../../src/nodes/time/TimeController';
import {
    entity,
    fakeExposedNode,
    seed,
} from '../../../helpers/controllerTestUtils';
import {
    FakeOutputNode,
    outputProperty,
    setupOutputPropertiesRed,
} from '../../../helpers/outputPropertiesHarness';

const T = TypedInputTypes;
const ENTITY_ID = 'input_datetime.alarm';

// Local time on Monday 15 June 2026, plus a number of days. No time zone
// changes its clocks around then.
const at = (hours: number, minutes = 0, seconds = 0, days = 0) =>
    new Date(2026, 5, 15 + days, hours, minutes, seconds);

// A date string without a zone, which Date reads as local time
const localIso = (date: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const NO_DAYS = {
    sunday: false,
    monday: false,
    tuesday: false,
    wednesday: false,
    thursday: false,
    friday: false,
    saturday: false,
};
const ALL_DAYS = Object.fromEntries(
    Object.keys(NO_DAYS).map((day) => [day, true]),
);

function createTime(
    state: string,
    config: Record<string, unknown> = {},
    attributes: Record<string, unknown> = {},
    { enabled = true }: { enabled?: boolean } = {},
) {
    const node = new FakeOutputNode({
        name: 'time',
        server: 'server_1',
        version: 5,
        entityId: ENTITY_ID,
        property: 'state',
        offset: '0',
        offsetType: T.Number,
        offsetUnits: 'minutes',
        randomOffset: false,
        repeatDaily: false,
        ...ALL_DAYS,
        ignorePastDate: false,
        ignoreUnknownUnavailable: false,
        outputProperties: [
            outputProperty(T.TriggerId, '', 'msg', 'topic'),
            outputProperty(T.EntityState, '', 'msg', 'payload'),
        ],
        exposeAsEntityConfig: '',
        ...config,
    });
    const { homeAssistant, websocket } = seed({
        [ENTITY_ID]: entity(ENTITY_ID, state, attributes),
    });
    const status = mock<Status>();
    const controller = new TimeController({
        ...createControllerDependencies(node as any, homeAssistant),
        node: node as unknown as TimeNode,
        exposedNode: fakeExposedNode(status, enabled),
    });

    return { controller, node, status, websocket };
}

// Schedule from the entity, as a state change or reconnect does
async function schedule(controller: TimeController) {
    controller.handleEvent();
    await vi.advanceTimersByTimeAsync(0);
}

// Move the clock to a time, firing any job on the way
async function advanceTo(date: Date) {
    await vi.advanceTimersByTimeAsync(date.getTime() - Date.now());
}

// Whether the node sends exactly when the clock reaches `date`, not a
// second sooner
async function firesAt(node: FakeOutputNode, date: Date) {
    await advanceTo(new Date(date.getTime() - 1000));
    const early = node.send.mock.calls.length;
    await advanceTo(date);
    return early === 0 && node.send.mock.calls.length === 1;
}

describe('TimeController', function () {
    beforeAll(function () {
        setupOutputPropertiesRed();
        vi.mocked(RED._).mockImplementation(
            (key: string, params?: Record<string, unknown>) =>
                params ? `${key} ${JSON.stringify(params)}` : key,
        );
    });

    beforeEach(function () {
        vi.useFakeTimers({ now: at(12) });
    });

    afterEach(function () {
        vi.useRealTimers();
    });

    describe('date formats', function () {
        it.each([
            { state: '13:40', fires: at(13, 40) },
            { state: '13:40:30', fires: at(13, 40, 30) },
            { state: '9:05', fires: at(9, 5, 0, 1), repeatDaily: true },
            { state: localIso(at(8, 0, 0, 1)), fires: at(8, 0, 0, 1) },
        ])(
            '"$state" fires at the right time',
            async function ({ state, fires, repeatDaily = false }) {
                const { controller, node, status } = createTime(state, {
                    repeatDaily,
                });

                await schedule(controller);

                expect(status.setText).toHaveBeenCalledWith(
                    expect.stringContaining('ha-time.status.next_at'),
                    { isIdle: true },
                );
                expect(await firesAt(node, fires)).toBe(true);
            },
        );

        it('reads the configured property', async function () {
            const { controller, node } = createTime(
                'on',
                { property: 'attributes.next' },
                { next: '14:00' },
            );

            await schedule(controller);

            expect(await firesAt(node, at(14))).toBe(true);
        });

        it('sends the output properties', async function () {
            const { controller, node, status } = createTime('12:30');

            await schedule(controller);
            await advanceTo(at(12, 30));

            expect(node.send).toHaveBeenCalledExactlyOnceWith({
                topic: ENTITY_ID,
                payload: '12:30',
            });
            expect(status.setSuccess).toHaveBeenCalledWith(
                'ha-time.status.sent',
            );
        });
    });

    describe('offset', function () {
        it.each([
            {
                offset: '30',
                offsetUnits: 'minutes',
                from: at(13),
                fires: at(13, 30),
            },
            { offset: '-1', offsetUnits: 'hours', from: at(14), fires: at(13) },
            {
                offset: '90',
                offsetUnits: 'seconds',
                from: at(13),
                fires: at(13, 1, 30),
            },
            {
                offset: '-1',
                offsetUnits: 'days',
                from: at(13, 0, 0, 1),
                fires: at(13),
            },
        ])(
            '$offset $offsetUnits moves the time',
            async function ({ offset, offsetUnits, from, fires }) {
                const { controller, node } = createTime(localIso(from), {
                    offset,
                    offsetUnits,
                });

                await schedule(controller);

                expect(await firesAt(node, fires)).toBe(true);
            },
        );

        it('evaluates a JSONata offset', async function () {
            const { controller, node } = createTime('13:00', {
                offset: '2 * 5',
                offsetType: T.JSONata,
            });

            await schedule(controller);

            expect(await firesAt(node, at(13, 10))).toBe(true);
        });

        it('fails an offset that is not a number', async function () {
            const { controller, node, status } = createTime('13:00', {
                offset: 'soon',
            });

            await schedule(controller);
            await advanceTo(at(23));

            expect(node.error).toHaveBeenCalledOnce();
            expect(status.setError).toHaveBeenCalledOnce();
            expect(node.send).not.toHaveBeenCalled();
        });

        it('picks a random time within the offset', async function () {
            vi.spyOn(Math, 'random').mockReturnValue(0.25);
            const { controller, node } = createTime('13:00', {
                offset: '40',
                randomOffset: true,
            });

            await schedule(controller);

            expect(await firesAt(node, at(13, 10))).toBe(true);
        });

        it('keeps a random negative offset ahead of now', async function () {
            vi.spyOn(Math, 'random').mockReturnValue(0.5);
            // 12:10 minus up to 20 minutes, but not before 12:00
            const { controller, node } = createTime('12:10', {
                offset: '-20',
                randomOffset: true,
            });

            await schedule(controller);

            expect(await firesAt(node, at(12, 5))).toBe(true);
        });
    });

    describe('repeat daily', function () {
        it('fires every day and shows the next time', async function () {
            const { controller, node, status } = createTime('13:00', {
                repeatDaily: true,
            });

            await schedule(controller);
            await advanceTo(at(13));
            await advanceTo(at(13, 0, 0, 1));

            expect(node.send).toHaveBeenCalledTimes(2);
            expect(status.setSuccess).toHaveBeenLastCalledWith(
                [
                    'ha-time.status.sent_and_next',
                    expect.objectContaining({ nextTime: expect.any(String) }),
                ],
                { isIdle: true },
            );
        });

        it('uses only the time of a full date', async function () {
            const { controller, node } = createTime(
                localIso(at(13, 0, 0, -30)),
                { repeatDaily: true },
            );

            await schedule(controller);

            expect(await firesAt(node, at(13))).toBe(true);
        });

        it('a time already past today fires tomorrow', async function () {
            const { controller, node } = createTime('11:00', {
                repeatDaily: true,
            });

            await schedule(controller);

            expect(node.warn).not.toHaveBeenCalled();
            expect(await firesAt(node, at(11, 0, 0, 1))).toBe(true);
        });

        it('fires only on the selected days', async function () {
            // Monday and Wednesday
            const { controller, node } = createTime('13:00', {
                repeatDaily: true,
                ...NO_DAYS,
                monday: true,
                wednesday: true,
            });

            await schedule(controller);
            await advanceTo(at(13));
            expect(node.send).toHaveBeenCalledTimes(1);
            await advanceTo(at(14, 0, 0, 1));
            expect(node.send).toHaveBeenCalledTimes(1);
            await advanceTo(at(13, 0, 0, 2));
            expect(node.send).toHaveBeenCalledTimes(2);
        });

        it('fails with no days selected', async function () {
            const { controller, node, status } = createTime('13:00', {
                repeatDaily: true,
                ...NO_DAYS,
            });

            await schedule(controller);
            await advanceTo(at(13, 0, 0, 7));

            expect(status.setError).toHaveBeenCalledWith(
                'ha-time.error.no_days_selected',
            );
            expect(node.send).not.toHaveBeenCalled();
        });
    });

    describe('past dates', function () {
        it.each([
            { state: '11:00', name: 'a time earlier today' },
            { state: localIso(at(9, 0, 0, -1)), name: 'yesterday' },
            { state: '12:30', offset: '-1', name: 'past after the offset' },
        ])(
            '$name warns and does not schedule',
            async function ({ state, offset = '0' }) {
                const { controller, node, status } = createTime(state, {
                    offset,
                    offsetUnits: 'hours',
                });

                await schedule(controller);
                await advanceTo(at(23, 59, 59, 1));

                expect(node.warn).toHaveBeenCalledExactlyOnceWith(
                    expect.stringContaining('ha-time.error.in_the_past'),
                );
                expect(status.setFailed).toHaveBeenCalledWith(
                    'ha-time.status.in_the_past',
                );
                expect(node.send).not.toHaveBeenCalled();
            },
        );

        it('ignore past dates skips the warning', async function () {
            const { controller, node, status } = createTime('11:00', {
                ignorePastDate: true,
            });

            await schedule(controller);

            expect(node.warn).not.toHaveBeenCalled();
            expect(status.setFailed).toHaveBeenCalledWith(
                'ha-time.status.in_the_past',
            );
        });
    });

    describe('one-off times', function () {
        it('a one-off date fires only once', async function () {
            const { controller, node } = createTime(localIso(at(13)));
            await schedule(controller);

            await advanceTo(at(13, 0, 0, 366));

            expect(node.send).toHaveBeenCalledOnce();
        });

        it('a date more than a year ahead does not fire this year', async function () {
            const { controller, node } = createTime(
                localIso(at(13, 0, 0, 380)),
            );
            await schedule(controller);

            await advanceTo(at(13, 0, 0, 30));

            expect(node.send).not.toHaveBeenCalled();
            expect(await firesAt(node, at(13, 0, 0, 380))).toBe(true);
        });

        // #1789
        it('a time in the current second sends straight away, not next year', async function () {
            vi.setSystemTime(new Date(at(13, 40).getTime() + 500));
            const { controller, node } = createTime('13:40');

            await schedule(controller);

            expect(node.send).toHaveBeenCalledOnce();
            expect(node.warn).not.toHaveBeenCalled();
            await advanceTo(at(13, 0, 0, 366));
            expect(node.send).toHaveBeenCalledOnce();
        });

        it('does not send again when rescheduled in the second it fired', async function () {
            const { controller, node } = createTime('13:40');
            await schedule(controller);
            await advanceTo(at(13, 40));

            await vi.advanceTimersByTimeAsync(500);
            await schedule(controller);
            await advanceTo(at(13, 0, 0, 366));

            expect(node.send).toHaveBeenCalledOnce();
        });
    });

    describe('invalid values', function () {
        it.each([
            {
                state: 'unavailable',
                error: 'home-assistant.status.unavailable',
            },
            { state: 'unknown', error: 'ha-time.error.invalid_date' },
            { state: 'tomorrow', error: 'ha-time.error.invalid_date' },
            { state: '25:00', error: 'ha-time.error.invalid_date' },
            {
                state: '1609382842709',
                error: 'ha-time.error.invalid_date',
            },
        ])('"$state" fails with $error', async function ({ state, error }) {
            const { controller, node, status } = createTime(state);

            await schedule(controller);
            await advanceTo(at(23, 59, 59, 1));

            expect(node.error).toHaveBeenCalledOnce();
            expect(status.setError).toHaveBeenCalledWith(
                expect.stringContaining(error),
            );
            expect(node.send).not.toHaveBeenCalled();
        });

        it('fails a number attribute', async function () {
            const { controller, node, status } = createTime(
                'on',
                { property: 'attributes.ts' },
                { ts: 1609382842709 },
            );

            await schedule(controller);

            expect(status.setError).toHaveBeenCalledWith(
                expect.stringContaining('ha-time.error.invalid_date'),
            );
            expect(node.send).not.toHaveBeenCalled();
        });

        it('fails a missing property', async function () {
            const { controller, status } = createTime('13:00', {
                property: 'attributes.missing',
            });

            await schedule(controller);

            expect(status.setError).toHaveBeenCalledWith(
                'ha-time.status.invalid_property',
            );
        });
    });

    describe('ignore unknown and unavailable', function () {
        const IGNORED = [
            {
                state: 'unavailable',
                statusText: 'home-assistant.status.unavailable',
            },
            { state: 'unknown', statusText: 'ha-time.status.unknown' },
        ];

        it.each(IGNORED)(
            'a value of $state is quiet and shows why',
            async function ({ state, statusText }) {
                const { controller, node, status } = createTime(state, {
                    ignoreUnknownUnavailable: true,
                });

                await schedule(controller);
                await advanceTo(at(23, 59, 59, 1));

                expect(node.send).not.toHaveBeenCalled();
                expect(node.error).not.toHaveBeenCalled();
                expect(node.warn).not.toHaveBeenCalled();
                expect(status.setError).not.toHaveBeenCalled();
                expect(status.setFailed).toHaveBeenCalledExactlyOnceWith(
                    statusText,
                );
            },
        );

        const ON = { ignoreUnknownUnavailable: true };
        const MISSING = { ...ON, property: 'attributes.missing' };

        it.each(IGNORED)(
            'a missing property of an entity that is $state is ignored',
            async function ({ state, statusText }) {
                const { controller, node, status } = createTime(state, MISSING);

                await schedule(controller);

                expect(node.send).not.toHaveBeenCalled();
                expect(node.error).not.toHaveBeenCalled();
                expect(node.warn).not.toHaveBeenCalled();
                expect(status.setFailed).toHaveBeenCalledExactlyOnceWith(
                    statusText,
                );
            },
        );

        it.each(['toString', 'constructor', ['unknown'], ['unavailable']])(
            'a value of %j still errors',
            async function (next) {
                const { controller, node, status } = createTime(
                    'on',
                    { ...ON, property: 'attributes.next' },
                    { next },
                );

                await schedule(controller);

                expect(node.error).toHaveBeenCalledOnce();
                expect(status.setFailed).not.toHaveBeenCalled();
            },
        );

        it.each([
            {
                name: 'a missing property of a healthy entity',
                state: 'on',
                config: MISSING,
            },
            {
                name: 'a nonexistent entity',
                state: 'unavailable',
                config: { ...ON, entityId: 'sensor.nope' },
            },
            { name: 'another bad value', state: 'tomorrow', config: ON },
        ])('$name still errors', async function ({ state, config }) {
            const { controller, node, status } = createTime(state, config);

            await schedule(controller);

            expect(node.error).toHaveBeenCalledOnce();
            expect(status.setFailed).not.toHaveBeenCalled();
        });

        it('schedules a time of an unavailable entity', async function () {
            const { controller, node } = createTime(
                'unavailable',
                { ...ON, property: 'attributes.next' },
                { next: '14:00' },
            );

            await schedule(controller);

            expect(await firesAt(node, at(14))).toBe(true);
        });

        it('cancels the pending timer and schedules again later', async function () {
            const { controller, node, websocket } = createTime('13:00', ON);
            await schedule(controller);

            websocket.states[ENTITY_ID] = entity(
                ENTITY_ID,
                'unavailable',
            ) as never;
            await schedule(controller);
            await advanceTo(at(13, 30));

            expect(node.send).not.toHaveBeenCalled();

            websocket.states[ENTITY_ID] = entity(ENTITY_ID, '14:00') as never;
            await schedule(controller);

            expect(await firesAt(node, at(14))).toBe(true);
        });

        it('does not evaluate a JSONata offset', async function () {
            const { controller, node } = createTime('unavailable', {
                ...ON,
                offset: '$nope()',
                offsetType: T.JSONata,
            });

            await schedule(controller);

            expect(node.error).not.toHaveBeenCalled();
        });
    });

    describe('rescheduling', function () {
        it('a new state replaces the scheduled time', async function () {
            const { controller, node, websocket } = createTime('13:00');
            await schedule(controller);

            websocket.states[ENTITY_ID] = entity(ENTITY_ID, '14:00') as never;
            await schedule(controller);
            await advanceTo(at(13, 30));

            expect(node.send).not.toHaveBeenCalled();
            expect(await firesAt(node, at(14))).toBe(true);
        });

        it('schedules nothing for an entity removed while the offset is worked out', async function () {
            let resolveOffset: (offset: number) => void = () => {};
            const evaluate = vi
                .spyOn(JSONataService.prototype, 'evaluate')
                .mockReturnValue(
                    new Promise((resolve) => (resolveOffset = resolve)),
                );
            const { controller, node, websocket } = createTime('13:00', {
                offset: '1',
                offsetType: T.JSONata,
            });
            await schedule(controller);

            websocket.states = {};
            controller.handleEntityRemoved();
            resolveOffset(0);
            await advanceTo(at(14));

            expect(node.send).not.toHaveBeenCalled();
            expect(node.error).not.toHaveBeenCalled();
            expect(vi.getTimerCount()).toBe(0);
            evaluate.mockRestore();
        });

        it('sends nothing while the exposed switch is off', async function () {
            const { controller, node } = createTime(
                '13:00',
                {},
                {},
                { enabled: false },
            );
            await schedule(controller);

            await advanceTo(at(14));

            expect(node.send).not.toHaveBeenCalled();
        });

        it('closing the node stops the schedule', async function () {
            const { controller, node } = createTime('13:00');
            await schedule(controller);

            node.emit('close', false, vi.fn());
            await advanceTo(at(14));

            expect(node.send).not.toHaveBeenCalled();
        });
    });
});
