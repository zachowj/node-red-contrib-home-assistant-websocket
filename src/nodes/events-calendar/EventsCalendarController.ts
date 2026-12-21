import ExposeAsMixin from '../../common/controllers/ExposeAsMixin';
import OutputController from '../../common/controllers/OutputController';
import {
    setIntervalWithErrorHandling,
    setTimeoutWithErrorHandling,
} from '../../common/errors/inputErrorHandler';
import { Provides } from '../../common/services/TypedInputService';
import { RED } from '../../globals';
import { getTimeInMilliseconds } from '../../helpers/utils';
import { EventsCalendarNode } from '.';
import CalendarItem, {
    createCalendarItem,
    ICalendarItem,
} from './CalendarItem';
import EventQueue from './EventQueue';
import {
    alignDateToMidnight,
    isTriggerTimeInPast,
    shortenString,
} from './helpers';
import { retryWithBackoff } from './retryWithBackoff';
import SentEventCache from './SentEventCache';

interface Timespan {
    start: Date;
    end: Date;
}

export interface QueuedCalendarEvent {
    triggerTime: Date; // The exact Date when this event should be triggered
    event: CalendarItem; // The original CalendarEvent
}

const ExposeAsController = ExposeAsMixin(
    OutputController<EventsCalendarNode, Provides<'calendarItem'>>,
);
export default class EventsCalendarController extends ExposeAsController {
    static readonly OVERLAP_MS = 60_000; // 1 minutes
    static readonly POLL_INTERVAL_MS = 900_000; // Default 15 minutes

    #scheduledTimer: NodeJS.Timeout | null = null;
    #sentCache = new SentEventCache();
    #timer: NodeJS.Timeout | null = null;
    #eventQueue: EventQueue = new EventQueue(this.#sentCache);

    /**
     * Starts the polling process if it is not already running.
     *
     * This method initiates an immediate poll and then schedules
     * subsequent polls at a configured interval. The polling process
     * is managed by a timer, which ensures that the `#poll` method
     * is executed repeatedly at the specified interval.
     */
    public async startPolling() {
        if (this.#timer) return;

        // Initial poll immediately
        await this.#poll();

        // Repeat at configured interval
        this.#timer = setIntervalWithErrorHandling(
            () => this.#poll(),
            EventsCalendarController.POLL_INTERVAL_MS,
            { status: this.status },
        );
    }

    /**
     * Stops polling and clears all scheduled events and timers when the node is closed.
     */
    protected onClose() {
        if (this.#timer) {
            clearInterval(this.#timer);
            this.#timer = null;
        }
        if (this.#scheduledTimer) {
            clearTimeout(this.#scheduledTimer);
            this.#scheduledTimer = null;
        }
        this.#eventQueue.clear();
        this.#sentCache.clear();
    }

    /**
     * Retrieves the offset in milliseconds based on the node's configuration.
     *
     * This method calculates the offset by fetching the value from the node's
     * configuration using the `typedInputService` and converting it into
     * milliseconds based on the specified offset units.
     *
     * @returns {Promise<number>} A promise that resolves to the offset in milliseconds.
     */
    async #getOffsetMs(): Promise<number> {
        const offsetNum = await this.typedInputService.getValue(
            this.node.config.offset,
            this.node.config.offsetType,
        );
        const nodeOffsetMs = getTimeInMilliseconds(
            offsetNum,
            this.node.config.offsetUnits,
        );
        return nodeOffsetMs;
    }

    /**
     * Calculates and retrieves the next time window (`Timespan`) based on the current time,
     * overlap, and polling interval. If no current time span exists, it creates an initial
     * time span. Otherwise, it calculates the next upcoming time span.
     *
     * @returns {Promise<Timespan>} A promise that resolves to the next time window (`Timespan`).
     */
    async #getNextWindow(): Promise<Timespan> {
        const currentMs = Date.now();
        const offsetMs = Math.abs(await this.#getOffsetMs());

        const timespan = {
            start: new Date(
                currentMs - EventsCalendarController.OVERLAP_MS - offsetMs,
            ),
            end: new Date(
                currentMs +
                    EventsCalendarController.POLL_INTERVAL_MS +
                    EventsCalendarController.OVERLAP_MS +
                    offsetMs,
            ),
        };

        return timespan;
    }

    /**
     * Fetches the calendar items in a time window.
     * @param timespan - Time window to fetch events for
     * @returns The items, or undefined if the fetch failed
     */
    async #fetchEvents(
        timespan: Timespan,
    ): Promise<ICalendarItem[] | undefined> {
        let calendarItems: ICalendarItem[] = [];

        try {
            calendarItems = await retryWithBackoff(
                () =>
                    this.homeAssistant.http.get(
                        `/calendars/${this.node.config.entityId}`,
                        {
                            start: timespan.start.toISOString(),
                            end: timespan.end.toISOString(),
                        },
                    ),
                {
                    retries: 5,
                    baseMs: 1_000,
                    maxMs: 30_000,
                    beforeRetry: (attempt, wait) => {
                        this.status.setFailed([
                            'ha-events-calendar.status.fetch_failed',
                            {
                                attempt: attempt + 1,
                                max_attempts: 5,
                                delay: Math.round(wait / 1000),
                            },
                        ]);
                    },
                    onGiveUp: (err) => {
                        this.status.setError([
                            'ha-events-calendar.status.fetch_max_failed',
                            {
                                error_message: err?.message ?? err,
                            },
                        ]);
                    },
                },
            );
        } catch {
            // Give up for this poll cycle
            return;
        }
        if (!Array.isArray(calendarItems)) return [];

        return calendarItems;
    }

    /**
     * Evaluate a single calendar event and determines if it should be added to the queue.
     * @param item - The calendar event to process.
     * @param allowPast - Keep the event even if its trigger time has passed.
     * @returns A QueuedCalendarEvent if the event is valid, or undefined otherwise.
     */
    async #evaluateEvent(
        item: CalendarItem,
        allowPast: boolean,
    ): Promise<QueuedCalendarEvent | undefined> {
        let baseTime = item.date(this.node.config.eventType);

        // Skip if already sent
        if (this.#sentCache.has(item.uniqueId)) return;

        // Align all-day events to midnight before applying offset
        if (item.isAllDayEvent) {
            baseTime = alignDateToMidnight(baseTime);
        }

        const offsetMs = (await this.#getOffsetMs()) ?? 0;

        // Calculate the trigger time with the offset
        const triggerTime = new Date(baseTime.getTime() + offsetMs);

        // Skip if the event's trigger time has already passed
        if (!allowPast && isTriggerTimeInPast(triggerTime, Date.now())) {
            return;
        }

        const filterText = this.node.config.filter
            ? await this.typedInputService.getValue(
                  this.node.config.filter,
                  this.node.config.filterType,
              )
            : undefined;

        // Skip if the event does not match the filter
        if (filterText && !item.summary.includes(filterText)) return;

        return {
            triggerTime,
            event: item,
        };
    }

    /**
     * Schedules the next event in the event queue. If a timer is already scheduled, it clears the existing timer
     * before scheduling a new one. The method calculates the delay based on the trigger time of the next event
     * in the queue and the current time. If the event queue is empty, the method exits without scheduling anything.
     *
     * Once the timer triggers, it processes the events in the queue and recursively schedules the next event.
     */
    #scheduleNextEvent() {
        if (this.#scheduledTimer) {
            clearTimeout(this.#scheduledTimer);
            this.#scheduledTimer = null;
        }

        if (this.#eventQueue.length === 0) return;

        const now = Date.now();
        const nextTriggerTime =
            this.#eventQueue.nextEvent!.triggerTime.getTime();
        const delay = Math.max(nextTriggerTime - now, 0);

        // Poll when an event is due, so it is checked before it is sent
        this.#scheduledTimer = setTimeoutWithErrorHandling(
            () => this.#poll(),
            delay,
            { status: this.status },
        );
    }

    /**
     * Processes and dispatches events from the event queue that are due to be triggered.
     *
     * This method iterates through the event queue and checks if the trigger time of the
     * next event is less than or equal to the current time (in seconds). If so, the event
     * is removed from the queue, processed, and dispatched. The method also updates the
     * node's status to indicate the event has been sent.
     */
    async #flushEvents() {
        const nowSecond = Math.floor(Date.now() / 1000);
        const offsetMs = (await this.#getOffsetMs()) ?? 0;

        while (this.#eventQueue.length > 0) {
            const nextEvent = this.#eventQueue.nextEvent!;
            const eventSecond = Math.floor(
                nextEvent.triggerTime.getTime() / 1000,
            );

            if (eventSecond > nowSecond) break;

            // Remove from queue
            this.#eventQueue.shift();

            // Double-check not to re-emit
            if (this.#sentCache.has(nextEvent.event.uniqueId)) {
                continue;
            }

            // Drop it if the exposed switch is off
            if (!this.isEnabled) continue;

            // Mark as sent before awaiting, so an overlapping poll can't queue it again
            this.#sentCache.mark(
                nextEvent.event,
                offsetMs,
                EventsCalendarController.OVERLAP_MS,
            );

            // Dispatch event
            const message = {};
            await this.setCustomOutputs(
                this.node.config.outputProperties,
                message,
                { calendarItem: nextEvent.event.convertToObject() },
            );
            this.node.send(message);
            this.status.setSuccess(
                RED._('ha-events-calendar.status.sent', {
                    summary: shortenString(nextEvent.event.summary, 32),
                }),
            );
        }
    }

    /**
     * Polls for events, refreshes the queue, sends the events that are due
     * and schedules the next one.
     *
     * Runs on the poll interval and whenever a queued event is due, so every
     * event is checked against the calendar before it is sent. If the fetch
     * fails, the queue is kept as it is and due events are sent anyway.
     */
    async #poll() {
        // Prune before polling/merging
        this.#sentCache.prune();

        const span = await this.#getNextWindow();
        const items = await this.#fetchEvents(span);

        // Keep the error status if the fetch gave up
        if (items) {
            await this.#refreshQueue(items);
            this.#updateQueueStatus();
        }

        // Dispatch and schedule
        await this.#flushEvents();
        this.#scheduleNextEvent();
    }

    /**
     * Rebuilds the queue from the events fetched for the current window.
     *
     * Every queued event falls in the window, so a queued event that isn't
     * fetched was cancelled or moved out of the window, and is dropped. A
     * queued event that moved gets its new trigger time, and is kept even if
     * that time has passed, so it is sent now. A new event is only added if
     * its trigger time is still to come.
     * @param items - The calendar items fetched for the current window.
     */
    async #refreshQueue(items: ICalendarItem[]) {
        const events: QueuedCalendarEvent[] = [];

        for (const raw of items) {
            const item = createCalendarItem(raw);
            const queued = this.#eventQueue.hasEvent(item.uniqueId);
            const event = await this.#evaluateEvent(item, queued);
            if (event) events.push(event);
        }

        this.#eventQueue.clear();
        for (const event of events) {
            this.#eventQueue.add(event);
        }
    }

    /**
     * Updates the node's status to reflect the current event queue state.
     *
     * - If there are multiple events queued, displays a message indicating the count.
     * - If there is one event queued, displays a message for a single queued event.
     * - If the queue is empty, displays a message indicating no events are queued, including the poll interval in minutes.
     */
    #updateQueueStatus() {
        const queueLength = this.#eventQueue.length;
        if (queueLength > 1) {
            this.status.setSending([
                'ha-events-calendar.status.queued-multi',
                {
                    count: this.#eventQueue.length,
                },
            ]);
        } else if (queueLength > 0) {
            this.status.setSending('ha-events-calendar.status.queued-one');
        } else {
            this.status.setSending([
                'ha-events-calendar.status.queued-none',
                {
                    minutes: EventsCalendarController.POLL_INTERVAL_MS / 60000,
                },
            ]);
        }
    }
}
