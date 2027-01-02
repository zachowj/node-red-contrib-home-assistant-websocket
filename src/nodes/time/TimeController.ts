import { CronosTask, scheduleTask } from 'cronosjs';
import selectn from 'selectn';

import ConfigError from '../../common/errors/ConfigError';
import ExposedOutputController from '../../common/exposedNode/ExposedOutputController';
import { Provides } from '../../common/services/TypedInputService';
import { TypedInputTypes } from '../../const';
import { RED } from '../../globals';
import { formatDate } from '../../helpers/date';
import {
    getTimeInMilliseconds,
    isValidDate,
    parseTime,
} from '../../helpers/utils';
import { TimeNode, TimeNodeProperties } from '.';

const DEFAULT_PROPERTY = 'state';
const UNAVAILABLE_STATUS = 'home-assistant.status.unavailable';

// The status of each value or entity state that the node can be told to ignore
// A Map, so that only these exact strings match
const IGNORED_STATUS = new Map<unknown, string>([
    ['unavailable', UNAVAILABLE_STATUS],
    ['unknown', 'ha-time.status.unknown'],
]);

export default class TimeController extends ExposedOutputController<
    TimeNode,
    Provides<'entity' | 'triggerId'>
> {
    #cronjob: CronosTask | null = null;
    #isProcessing = false;
    #shouldRunAgain = false;
    // The second the timer last fired in
    #lastFiredAt: number | undefined;

    #createCronjob(crontab: string) {
        this.node.debug(`Creating cronjob: ${crontab}`);
        this.#cronjob = scheduleTask(
            crontab,
            async () => {
                try {
                    await this.#onTimer();
                } catch (e) {
                    this.node.error(e);
                    this.status.setError();
                }
            },
            {},
        );
    }

    #destoryCronjob() {
        if (this.#cronjob != null) {
            this.node.debug(`Destroying cronjob: ${this.#cronjob?.nextRun}`);
            this.#cronjob.stop();
            this.#cronjob = null;
        }
    }

    #checkValidDateString(str?: string | number) {
        if (str === 'unavailable') {
            throw new ConfigError(UNAVAILABLE_STATUS);
        }
        if (typeof str !== 'string' && typeof str !== 'number') {
            throw new ConfigError('ha-time.status.invalid_property');
        }
    }

    #formatDate(d?: Date) {
        return formatDate({
            date: d,
            options: {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
            },
        });
    }

    #getEntity() {
        return this.homeAssistant.websocket.getState(this.node.config.entityId);
    }

    /**
     * The status to show for a schedule attempt that is to be ignored. A
     * missing value takes the state of its entity.
     */
    #getIgnoredStatus(value: unknown, entity?: { state: string }) {
        if (!this.node.config.ignoreUnknownUnavailable) return;

        return IGNORED_STATUS.get(value ?? entity?.state);
    }

    async #getOffset() {
        let offset = this.node.config.offset || '0';
        if (this.node.config.offsetType === TypedInputTypes.JSONata) {
            offset = await this.jsonataService.evaluate(offset);
        }
        const offsetMs = getTimeInMilliseconds(
            Number(offset),
            this.node.config.offsetUnits,
        );

        if (isNaN(offsetMs)) {
            throw new ConfigError(['ha-time.error.offset_nan', { offset }]);
        }

        return Number(offsetMs);
    }

    #getRandomOffset(date: Date, offset: number) {
        // if not repeating stay ahead of current time
        if (!this.node.config.repeatDaily && Math.sign(offset) === -1) {
            const cronTimestamp = date.getTime();
            const maxOffset =
                Math.max(Date.now(), cronTimestamp + offset) - cronTimestamp;
            return maxOffset * Math.random();
        }

        return offset * Math.random();
    }

    #getDays() {
        const days = {
            sunday: 0,
            monday: 1,
            tuesday: 2,
            wednesday: 3,
            thursday: 4,
            friday: 5,
            saturday: 6,
        } as const;

        const selectedDays = Object.keys(days).reduce((acc, day) => {
            if (this.node.config[day as keyof TimeNodeProperties]) {
                acc.push(days[day as keyof typeof days]);
            }
            return acc;
        }, [] as number[]);

        if (selectedDays.length === 0) {
            throw new ConfigError('ha-time.error.no_days_selected');
        }

        return selectedDays.length === 7 ? '*' : selectedDays.join(',');
    }

    async #onTimer() {
        // A one-off time is done once it fires
        if (!this.node.config.repeatDaily) {
            this.#destoryCronjob();
        }
        if (this.isEnabled === false) {
            // The job moves on to its next run once this callback returns
            await Promise.resolve();
            this.#updateNextRun();
            return;
        }

        const now = new Date();
        this.#lastFiredAt = Math.floor(now.getTime() / 1000) * 1000;
        const entity = this.#getEntity();

        const msg = {};
        await this.setCustomOutputs(this.node.config.outputProperties, msg, {
            entity,
            triggerId: entity?.entity_id,
        });

        if (this.node.config.repeatDaily) {
            const sentTime = this.#formatDate(now);
            // convert luxon to date
            const nextTime = this.#formatDate(this.#cronjob?.nextRun);
            this.status.setSuccess(
                [
                    'ha-time.status.sent_and_next',
                    {
                        sentTime,
                        nextTime,
                    },
                ],
                { isIdle: true },
            );
        } else {
            this.status.setSuccess('ha-time.status.sent');
        }

        this.node.send(msg);
    }

    /** Shows the next run, if there is one */
    #updateNextRun() {
        if (!this.#cronjob) {
            this.status.set(undefined, { isIdle: true });
            return;
        }

        const nextTime = this.#formatDate(this.#cronjob.nextRun);
        this.status.setText(RED._('ha-time.status.next_at', { nextTime }), {
            isIdle: true,
        });
    }

    protected onClose() {
        this.#destoryCronjob();
    }

    async #processEvent() {
        if (this.#isProcessing) return;
        this.#isProcessing = true;

        try {
            do {
                this.#shouldRunAgain = false;

                const property = this.node.config.property || DEFAULT_PROPERTY;
                const entity = this.#getEntity();
                const dateString = selectn(property, entity);
                let date: Date | undefined;
                let offset;

                this.#destoryCronjob();

                const ignoredStatus = this.#getIgnoredStatus(
                    dateString,
                    entity,
                );
                if (ignoredStatus) {
                    this.status.setFailed(ignoredStatus);
                    return;
                }

                // Validate inputs
                this.#checkValidDateString(dateString);
                offset = await this.#getOffset();
                // Removed while the offset was worked out
                if (entity && !this.#getEntity()) continue;
                const digits =
                    typeof dateString === 'string'
                        ? parseTime(dateString)
                        : undefined;

                // Doesn't match time format 00:00:00
                if (!digits) {
                    // A number has no clear unit or epoch
                    if (
                        typeof dateString !== 'string' ||
                        !isValidDate(dateString)
                    ) {
                        throw new ConfigError(
                            [
                                'ha-time.error.invalid_date',
                                { date: dateString },
                            ],
                            'ha-time.status.invalid_date',
                        );
                    }
                    date = new Date(dateString);
                } else {
                    date = new Date();
                    date.setHours(digits.hour);
                    date.setMinutes(digits.minutes);
                    date.setSeconds(digits.seconds);
                }

                // plus minus offset
                if (offset !== 0) {
                    if (this.node.config.randomOffset) {
                        offset = this.#getRandomOffset(date, offset);
                    }
                    const timestamp = date.getTime() + offset;
                    date.setTime(timestamp);
                }
                // The cron only has seconds
                date.setMilliseconds(0);

                let crontab = `${date.getSeconds()} ${date.getMinutes()} ${date.getHours()} ${date.getDate()} ${
                    date.getMonth() + 1
                } * ${date.getFullYear()}`;
                const thisSecond = Math.floor(Date.now() / 1000) * 1000;

                // Create repeating crontab string
                if (this.node.config.repeatDaily) {
                    const days = this.#getDays();
                    crontab = `${date.getSeconds()} ${date.getMinutes()} ${date.getHours()} * * ${days}`;
                } else if (date.getTime() === thisSecond) {
                    // Too late to schedule, but not past. Don't send again if
                    // the timer has just fired for it.
                    if (this.#lastFiredAt !== thisSecond) {
                        await this.#onTimer();
                    }
                    return;
                } else if (date.getTime() < thisSecond) {
                    if (!this.node.config.ignorePastDate) {
                        this.node.warn(
                            RED._('ha-time.error.in_the_past', {
                                date: dateString,
                            }),
                        );
                    }
                    this.status.setFailed('ha-time.status.in_the_past');
                    return;
                }

                this.#createCronjob(crontab);

                this.#updateNextRun();
            } while (this.#shouldRunAgain);
        } catch (e) {
            if (e instanceof Error) {
                this.node.error(e);
                this.status.setError(e.message);
            }
        } finally {
            this.#isProcessing = false;
        }
    }

    // The schedule came from the entity's state, so it goes with the entity
    handleEntityRemoved() {
        this.#destoryCronjob();
        this.status.setFailed('home-assistant.status.not_found');
    }

    handleEvent() {
        this.#shouldRunAgain = true;
        this.#processEvent();
    }
}
