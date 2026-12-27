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
import Status from '../../../../src/common/status/Status';
import { TypedInputTypes } from '../../../../src/const';
import { RED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import { EventsCalendarNode } from '../../../../src/nodes/events-calendar';
import { RawCalendarItem } from '../../../../src/nodes/events-calendar/CalendarItem';
import { CalendarEventType } from '../../../../src/nodes/events-calendar/const';
import EventsCalendarController from '../../../../src/nodes/events-calendar/EventsCalendarController';
import {
    parseCalendarDate,
    toLocalISOWithOffset,
} from '../../../../src/nodes/events-calendar/helpers';
import { fakeExposedNode } from '../../../helpers/controllerTestUtils';
import {
    FakeOutputNode,
    outputProperty,
    setupOutputPropertiesRed,
} from '../../../helpers/outputPropertiesHarness';

const T = TypedInputTypes;
const ENTITY_ID = 'calendar.home';

// Local time on Monday 15 June 2026, plus a number of days
const at = (hours: number, minutes = 0, seconds = 0, days = 0) =>
    new Date(2026, 5, 15 + days, hours, minutes, seconds);

const timed = (summary: string, start: Date, end: Date, extra = {}) => ({
    summary,
    start: { dateTime: toLocalISOWithOffset(start) },
    end: { dateTime: toLocalISOWithOffset(end) },
    ...extra,
});

function createCalendar(
    config: Record<string, unknown> = {},
    { enabled = true }: { enabled?: boolean } = {},
) {
    const node = new FakeOutputNode({
        name: 'calendar',
        server: 'server_1',
        version: 0,
        exposeAsEntityConfig: '',
        entityId: ENTITY_ID,
        filter: '',
        filterType: T.String,
        eventType: CalendarEventType.Start,
        offset: '0',
        offsetType: T.Number,
        offsetUnits: 'minutes',
        outputProperties: [
            outputProperty(T.CalendarItem, '', 'msg', 'payload'),
        ],
        ...config,
    });
    // The calendar, as Home Assistant would return it for a time window
    const calendar: RawCalendarItem[] = [];
    const http = mock<HttpAPI>();
    http.get.mockImplementation(async (_path, params) => {
        const { start, end } = params as { start: string; end: string };
        return calendar.filter(
            (item) =>
                parseCalendarDate(item.end) > new Date(start) &&
                parseCalendarDate(item.start) < new Date(end),
        ) as never;
    });
    const homeAssistant = mock<HomeAssistant>({ http });
    const status = mock<Status>();
    const controller = new EventsCalendarController({
        ...createControllerDependencies(node as any, homeAssistant),
        node: node as unknown as EventsCalendarNode,
        exposedNode: fakeExposedNode(status, enabled),
    });

    return { calendar, controller, http, node, status };
}

async function advanceTo(date: Date) {
    await vi.advanceTimersByTimeAsync(date.getTime() - Date.now());
}

// Summaries of everything sent so far
const sent = (node: FakeOutputNode) =>
    node.send.mock.calls.map(([msg]) => msg.payload.summary);

// Records each send as "summary hh:mm"
function sendTimes(node: FakeOutputNode) {
    const times: string[] = [];
    node.send.mockImplementation((msg) => {
        const d = new Date();
        const minutes = String(d.getMinutes()).padStart(2, '0');
        times.push(`${msg.payload.summary} ${d.getHours()}:${minutes}`);
    });
    return times;
}

describe('EventsCalendarController', function () {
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

    describe('polling', function () {
        it('fetches the next 15 minutes, with a minute of overlap', async function () {
            const { controller, http } = createCalendar();

            await controller.startPolling();

            expect(http.get).toHaveBeenCalledExactlyOnceWith(
                `/calendars/${ENTITY_ID}`,
                {
                    start: new Date(at(11, 59)).toISOString(),
                    end: new Date(at(12, 16)).toISOString(),
                },
            );
        });

        it('widens the window by the offset', async function () {
            const { controller, http } = createCalendar({ offset: '-30' });

            await controller.startPolling();

            expect(http.get.mock.calls[0][1]).toEqual({
                start: new Date(at(11, 29)).toISOString(),
                end: new Date(at(12, 46)).toISOString(),
            });
        });

        it('polls every 15 minutes, once', async function () {
            const { controller, http } = createCalendar();

            await controller.startPolling();
            await controller.startPolling();
            await advanceTo(at(12, 45));

            expect(http.get).toHaveBeenCalledTimes(4);
        });

        it.each([
            {
                count: 0,
                expected: [
                    'ha-events-calendar.status.queued-none',
                    { minutes: 15 },
                ],
            },
            { count: 1, expected: 'ha-events-calendar.status.queued-one' },
            {
                count: 2,
                expected: [
                    'ha-events-calendar.status.queued-multi',
                    { count: 2 },
                ],
            },
        ])('shows $count queued events', async function ({ count, expected }) {
            const { calendar, controller, status } = createCalendar();
            for (let i = 0; i < count; i++) {
                calendar.push(
                    timed(`Event ${i}`, at(12, 5 + i), at(13, 5 + i)),
                );
            }

            await controller.startPolling();

            expect(status.setSending).toHaveBeenCalledWith(expected, {
                isIdle: true,
            });
        });

        it('retries a failed fetch and recovers on the next poll', async function () {
            const { calendar, controller, http, node, status } =
                createCalendar();
            calendar.push(timed('Later', at(12, 20), at(13)));
            http.get.mockRejectedValueOnce({ code: 'ECONNRESET' });

            const polling = controller.startPolling();
            await vi.advanceTimersByTimeAsync(1000);
            await polling;

            expect(status.setFailed).toHaveBeenCalledWith([
                'ha-events-calendar.status.fetch_failed',
                { attempt: 1, max_attempts: 5, delay: 1 },
            ]);
            expect(http.get).toHaveBeenCalledTimes(2);
            await advanceTo(at(12, 20));
            expect(sent(node)).toEqual(['Later']);
        });

        it('keeps the error status when a fetch gives up', async function () {
            const { controller, http, status } = createCalendar();
            http.get.mockRejectedValue({
                response: { status: 404 },
                message: 'Not found',
            });

            await controller.startPolling();

            expect(status.setError).toHaveBeenCalledOnce();
            expect(status.setSending).not.toHaveBeenCalled();
        });

        it('closing the node stops polling and queued events', async function () {
            const { calendar, controller, http, node } = createCalendar();
            calendar.push(timed('Soon', at(12, 5), at(13)));
            await controller.startPolling();

            node.emit('close', false, vi.fn());
            await advanceTo(at(13));

            expect(http.get).toHaveBeenCalledOnce();
            expect(node.send).not.toHaveBeenCalled();
        });
    });

    describe('scheduling', function () {
        it('sends each event at its own time, to the second', async function () {
            const { calendar, controller, node } = createCalendar();
            calendar.push(
                timed('First', at(12, 5), at(13)),
                timed('Second', at(12, 5, 40), at(13)),
            );

            await controller.startPolling();
            await advanceTo(at(12, 4, 59));
            expect(node.send).not.toHaveBeenCalled();
            await advanceTo(at(12, 5, 39));
            expect(sent(node)).toEqual(['First']);
            await advanceTo(at(12, 5, 40));
            expect(sent(node)).toEqual(['First', 'Second']);
        });

        it('sends at the end time for end events', async function () {
            const { calendar, controller, node } = createCalendar({
                eventType: CalendarEventType.End,
            });
            calendar.push(timed('Meeting', at(11, 30), at(12, 10)));

            await controller.startPolling();
            await advanceTo(at(12, 9, 59));
            expect(node.send).not.toHaveBeenCalled();
            await advanceTo(at(12, 10));

            expect(sent(node)).toEqual(['Meeting']);
        });

        it('skips an event that has already started', async function () {
            const { calendar, controller, node } = createCalendar();
            calendar.push(timed('Started', at(11, 50), at(13)));

            await controller.startPolling();
            await advanceTo(at(14));

            expect(node.send).not.toHaveBeenCalled();
        });

        it('picks up an event in a later poll', async function () {
            const { calendar, controller, node } = createCalendar();
            calendar.push(timed('Later', at(12, 40), at(13)));

            await controller.startPolling();
            await advanceTo(at(12, 39, 59));
            expect(node.send).not.toHaveBeenCalled();
            await advanceTo(at(12, 40));

            expect(sent(node)).toEqual(['Later']);
        });

        it('sends an event that two polls return once', async function () {
            const { calendar, controller, node } = createCalendar();
            // In the 12:00 window and the 12:15 window
            calendar.push(timed('Overlap', at(12, 15, 30), at(13)));

            await controller.startPolling();
            await advanceTo(at(13));

            expect(sent(node)).toEqual(['Overlap']);
        });

        it.each([
            { offset: '-5', fires: at(12, 5) },
            { offset: '10', fires: at(12, 20) },
        ])(
            'an offset of $offset minutes moves the send time',
            async function ({ offset, fires }) {
                const { calendar, controller, node } = createCalendar({
                    offset,
                });
                calendar.push(timed('Bins', at(12, 10), at(13)));

                await controller.startPolling();
                await advanceTo(new Date(fires.getTime() - 1000));
                expect(node.send).not.toHaveBeenCalled();
                await advanceTo(fires);

                expect(sent(node)).toEqual(['Bins']);
            },
        );

        it('sends an all-day event at midnight, plus the offset', async function () {
            const { calendar, controller, node } = createCalendar({
                offset: '7',
                offsetUnits: 'hours',
            });
            calendar.push({
                summary: 'Holiday',
                start: { date: '2026-06-16' },
                end: { date: '2026-06-17' },
            });
            await controller.startPolling();
            await advanceTo(at(6, 59, 59, 1));
            expect(node.send).not.toHaveBeenCalled();
            await advanceTo(at(7, 0, 0, 1));

            expect(sent(node)).toEqual(['Holiday']);
        });
    });

    describe('output and filter', function () {
        it('sends the calendar item', async function () {
            const { calendar, controller, node, status } = createCalendar();
            calendar.push(
                timed('Dentist', at(12, 5), at(13), {
                    description: 'Check-up',
                    location: 'Town',
                    uid: 'abc',
                }),
            );

            await controller.startPolling();
            await advanceTo(at(12, 5));

            expect(node.send).toHaveBeenCalledExactlyOnceWith({
                payload: {
                    summary: 'Dentist',
                    description: 'Check-up',
                    location: 'Town',
                    uid: 'abc',
                    recurrence_id: undefined,
                    rrule: undefined,
                    start: toLocalISOWithOffset(at(12, 5)),
                    end: toLocalISOWithOffset(at(13)),
                    all_day: false,
                },
            });
            expect(status.setSuccess).toHaveBeenCalledWith(
                expect.stringContaining('Dentist'),
            );
        });

        it('only sends events whose summary contains the filter', async function () {
            const { calendar, controller, node } = createCalendar({
                filter: 'Bins',
            });
            calendar.push(
                timed('Put the Bins out', at(12, 5), at(13)),
                timed('Dentist', at(12, 6), at(13)),
            );

            await controller.startPolling();
            await advanceTo(at(13));

            expect(sent(node)).toEqual(['Put the Bins out']);
        });

        it('sends nothing while the exposed switch is off', async function () {
            const { calendar, controller, node } = createCalendar(
                {},
                { enabled: false },
            );
            calendar.push(timed('Soon', at(12, 5), at(13)));

            await controller.startPolling();
            await advanceTo(at(13));

            expect(node.send).not.toHaveBeenCalled();
        });
    });

    describe('calendar changes', function () {
        it('a cancelled event is not sent', async function () {
            const { calendar, controller, node } = createCalendar();
            calendar.push(timed('Cancelled', at(12, 14), at(13)));

            await controller.startPolling();
            await advanceTo(at(12, 5));
            calendar.length = 0;
            await advanceTo(at(13));

            expect(node.send).not.toHaveBeenCalled();
        });

        it.each([{ uid: 'u1' }, {}])(
            'an event moved later is sent once, at its new time (%o)',
            async function (extra) {
                const { calendar, controller, node } = createCalendar();
                const times = sendTimes(node);
                calendar.push(timed('Moved', at(12, 10), at(13), extra));

                await controller.startPolling();
                await advanceTo(at(12, 5));
                calendar[0] = timed('Moved', at(12, 40), at(13, 30), extra);
                await advanceTo(at(13, 30));

                expect(times).toEqual(['Moved 12:40']);
            },
        );

        it('an event moved later within the window is sent at its new time', async function () {
            const { calendar, controller, node } = createCalendar();
            const times = sendTimes(node);
            calendar.push(timed('Moved', at(12, 10), at(13), { uid: 'u1' }));

            await controller.startPolling();
            await advanceTo(at(12, 5));
            calendar[0] = timed('Moved', at(12, 12), at(13), { uid: 'u1' });
            await advanceTo(at(13));

            expect(times).toEqual(['Moved 12:12']);
        });

        it('an event moved earlier is sent at its new time once a fetch sees it', async function () {
            const { calendar, controller, node } = createCalendar();
            const times = sendTimes(node);
            calendar.push(
                timed('Other', at(12, 5), at(13)),
                timed('Moved', at(12, 14), at(13), { uid: 'u1' }),
            );

            await controller.startPolling();
            await advanceTo(at(12, 2));
            calendar[1] = timed('Moved', at(12, 10), at(13), { uid: 'u1' });
            await advanceTo(at(13));

            expect(times).toEqual(['Other 12:05', 'Moved 12:10']);
        });

        it('an event moved to a time that has passed is sent when noticed', async function () {
            const { calendar, controller, node } = createCalendar();
            const times = sendTimes(node);
            calendar.push(timed('Moved', at(12, 14), at(13), { uid: 'u1' }));

            await controller.startPolling();
            await advanceTo(at(12, 10));
            calendar[0] = timed('Moved', at(12, 8), at(13), { uid: 'u1' });
            await advanceTo(at(13));

            expect(times).toEqual(['Moved 12:14']);
        });

        it('sends a due event anyway if the check fails', async function () {
            const { calendar, controller, http, node } = createCalendar();
            calendar.push(timed('Soon', at(12, 5), at(13)));

            await controller.startPolling();
            http.get.mockRejectedValue({ response: { status: 404 } });
            await advanceTo(at(12, 5));

            expect(sent(node)).toEqual(['Soon']);
        });
    });
});
