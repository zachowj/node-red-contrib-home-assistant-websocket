import { enabledLeaves } from '../../common/conditions/enabledLeaves';
import { evaluateConditions } from '../../common/conditions/evaluateConditions';
import { hasConditions } from '../../common/conditions/hasConditions';
import ConfigError from '../../common/errors/ConfigError';
import { setTimeoutWithErrorHandling } from '../../common/errors/inputErrorHandler';
import ExposedOutputController, {
    ExposedOutputControllerConstructor,
} from '../../common/exposedNode/ExposedOutputController';
import KeyedSerialQueue from '../../common/KeyedSerialQueue';
import { Provides } from '../../common/services/TypedInputService';
import { getTimeInMilliseconds, getWaitStatusText } from '../../helpers/utils';
import {
    DeepReadonly,
    HassEntity,
    HassStateChangedEvent,
} from '../../types/home-assistant';
import { NodeMessage } from '../../types/nodes';
import { EventsStateNode } from '.';

interface EventsStateNodeConstructor extends ExposedOutputControllerConstructor<EventsStateNode> {
    haBooleans: string[];
}

// An entity's For timer. An entity without one is waiting for its conditions to
// pass
interface EntityTimer {
    // `ending` is building the timer's message. `sent` stops another timer from
    // starting until the conditions fail
    phase: 'waiting' | 'ending' | 'sent';
    // The event that started the timer, which the message is built from
    startEvent: DeepReadonly<HassStateChangedEvent>;
    // The entity as of its latest event that wasn't ignored
    latestEntity: DeepReadonly<HassEntity> | null;
    timeoutId?: NodeJS.Timeout;
}

enum State {
    Unknown = 'unknown',
    Unavailable = 'unavailable',
}

export default class EventsStateController extends ExposedOutputController<
    EventsStateNode,
    Provides<'entity' | 'eventData' | 'prevEntity' | 'triggerId'>
> {
    #haBooleans: string[];
    // Events for the same entity are processed one at a time, in arrival
    // order, so an older event can never undo the timer of a newer one.
    #entityQueue = new KeyedSerialQueue();
    #timers = new Map<string, EntityTimer>();
    // What started before the node was last disabled sends and starts nothing,
    // even if the node is enabled again by the time it finishes
    #timesDisabled = 0;

    constructor(props: EventsStateNodeConstructor) {
        super(props);
        this.#haBooleans = props.haBooleans;
    }

    async #getTimerValue() {
        if (this.node.config.for === '') return 0;
        const timer = await this.typedInputService.getValue(
            this.node.config.for,
            this.node.config.forType,
        );

        if (isNaN(timer) || timer < 0) {
            throw new ConfigError([
                'server-state-changed.error.invalid_for',
                { for: timer, type: this.node.config.forType },
            ]);
        }

        return Number(timer);
    }

    #isEventValid(evt: DeepReadonly<HassStateChangedEvent>) {
        const oldState = evt.event?.old_state?.state;
        const newState = evt.event?.new_state?.state;

        if (
            (this.node.config.ignorePrevStateNull && !evt.event.old_state) ||
            (this.node.config.ignorePrevStateUnknown &&
                oldState === State.Unknown) ||
            (this.node.config.ignorePrevStateUnavailable &&
                oldState === State.Unavailable) ||
            (this.node.config.ignoreCurrentStateUnknown &&
                newState === State.Unknown) ||
            (this.node.config.ignoreCurrentStateUnavailable &&
                newState === State.Unavailable)
        ) {
            return false;
        }

        return true;
    }

    public async onHaEventsStateChanged(
        evt: DeepReadonly<HassStateChangedEvent>,
        runAll = false,
    ): Promise<void> {
        // A removed entity sends nothing, but its For can't go on
        if (!evt.event.new_state) {
            return this.#entityQueue.enqueue(evt.entity_id, async () =>
                this.#onEntityRemoved(evt.entity_id),
            );
        }

        if (
            this.isEnabled === false ||
            !this.homeAssistant.isHomeAssistantRunning ||
            !this.#isEventValid(evt)
        ) {
            return;
        }

        const timesDisabled = this.#timesDisabled;

        return this.#entityQueue.enqueue(evt.entity_id, () =>
            this.#handleStateChanged(evt, runAll, timesDisabled),
        );
    }

    #onEntityRemoved(entityId: string) {
        const wasWaiting = this.#timers.get(entityId)?.phase === 'waiting';
        this.#clearTimer(entityId);
        // Drops the waiting status, unless another entity is still waiting
        if (
            wasWaiting &&
            ![...this.#timers.values()].some(({ phase }) => phase === 'waiting')
        ) {
            this.status.set(undefined, { isIdle: true });
        }
    }

    get #hasEnabledConditions(): boolean {
        return enabledLeaves(this.node.config.conditions).length > 0;
    }

    #evaluateConditions(
        entity: DeepReadonly<HassEntity> | null,
        prevEntity: DeepReadonly<HassEntity> | null,
    ): Promise<boolean> {
        return evaluateConditions(this.node.config.conditions, {
            node: this.node,
            entity,
            prevEntity,
            getState: (id) => this.homeAssistant.websocket.getState(id),
            haBooleans: this.#haBooleans,
            jsonataService: this.jsonataService,
            typedInputService: this.typedInputService,
        });
    }

    async #handleStateChanged(
        evt: DeepReadonly<HassStateChangedEvent>,
        runAll: boolean,
        timesDisabled: number,
    ) {
        const entityId = evt.entity_id;
        const { old_state: oldEntity, new_state: newEntity } = evt.event;
        const isSameState = oldEntity?.state === newEntity?.state;
        const hasEnabledConditions = this.#hasEnabledConditions;
        // "Current state equals previous state" is ignored
        const skipOutput =
            runAll === false &&
            this.node.config.outputOnlyOnStateChange === true &&
            isSameState;

        // TODO: Remove in version 2.0
        const pre1For = this.node.config.pre1For === true;

        if (skipOutput && (!hasEnabledConditions || pre1For)) return;

        const current = this.#timers.get(entityId);
        const isWaiting = current?.phase === 'waiting';
        if (current) current.latestEntity = newEntity;

        const timer = await this.#getTimerValue();
        // With a timer, a change of attributes can still start or cancel it
        if (skipOutput && timer === 0) return;

        const passed = await this.#evaluateConditions(
            newEntity,
            // The timer's own start has to keep passing: by the next event the
            // previous state is a different one
            isWaiting && !pre1For
                ? current.startEvent.event.old_state
                : oldEntity,
        );
        if (timesDisabled !== this.#timesDisabled) return;

        if (timer === 0) {
            if (!passed) {
                this.#clearTimer(entityId);
            } else if (current) {
                clearTimeout(current.timeoutId);
                current.phase = 'sent';
            }
            await this.output(evt, passed);
            return;
        }

        // Don't run timers for on connection updates
        if (runAll) return;

        // TODO: Remove in version 2.0
        if (pre1For) {
            // Only a change of state starts or cancels the timer
            if (isSameState) return;
            if (!passed) {
                this.#clearTimer(entityId);
                await this.output(evt, false);
            } else if (
                !current ||
                !hasConditions(this.node.config.conditions)
            ) {
                this.#startTimer(evt, timer);
            }
            return;
        }

        if (!hasEnabledConditions) {
            // For is how long the state hasn't changed
            if (!isSameState) this.#startTimer(evt, timer);
            return;
        }

        if (passed) {
            if (!current) this.#startTimer(evt, timer);
            return;
        }

        this.#clearTimer(entityId);
        if (isWaiting || !isSameState) await this.output(evt, false);
    }

    #startTimer(evt: DeepReadonly<HassStateChangedEvent>, duration: number) {
        const { forUnits } = this.node.config;
        const entityId = evt.entity_id;
        this.#clearTimer(entityId);

        this.status.setText(getWaitStatusText(duration, forUnits));

        const timer: EntityTimer = {
            phase: 'waiting',
            startEvent: evt,
            latestEntity: evt.event.new_state,
        };
        timer.timeoutId = setTimeoutWithErrorHandling(
            () =>
                this.#entityQueue.enqueue(entityId, () =>
                    this.#handleTimerEnd(entityId, timer),
                ),
            getTimeInMilliseconds(duration, forUnits),
            { done: (e) => this.node.error(e), status: this.status },
        );
        this.#timers.set(entityId, timer);
    }

    async #handleTimerEnd(entityId: string, timer: EntityTimer) {
        // A newer event, queued before this, or the node closing may have
        // replaced or cancelled this timer
        const isCurrent = () =>
            this.#timers.get(entityId) === timer && timer.phase === 'waiting';
        if (!isCurrent()) return;

        try {
            // Other entities, context and time can change without an event here
            const passed =
                // TODO: Remove in version 2.0: 0.89.x didn't check again
                this.node.config.pre1For === true ||
                (await this.#evaluateConditions(
                    timer.latestEntity,
                    timer.startEvent.event.old_state,
                ));
            if (!isCurrent()) return;

            timer.phase = 'ending';
            await this.output(timer.startEvent, passed);
            if (passed) {
                timer.phase = 'sent';
            } else {
                this.#timers.delete(entityId);
            }
        } catch (e) {
            // Let the next passing change start again
            this.#timers.delete(entityId);
            throw e;
        }
    }

    #clearTimer(entityId: string) {
        clearTimeout(this.#timers.get(entityId)?.timeoutId);
        this.#timers.delete(entityId);
    }

    #clearAllTimers() {
        for (const entityId of this.#timers.keys()) {
            this.#clearTimer(entityId);
        }
    }

    protected onDisabled() {
        this.#timesDisabled++;
        const wasWaiting = [...this.#timers.values()].some(
            (timer) => timer.phase !== 'sent',
        );
        this.#clearAllTimers();
        // Drops the waiting status for the connection or a standing problem
        if (wasWaiting) this.status.set(undefined, { isIdle: true });
    }

    protected onClose() {
        this.#clearAllTimers();
    }

    async output(
        eventMessage: DeepReadonly<HassStateChangedEvent>,
        condition: boolean,
    ) {
        const timesDisabled = this.#timesDisabled;
        const config = this.node.config;
        const message: NodeMessage = {};
        await this.setCustomOutputs(config.outputProperties, message, {
            entity: eventMessage.event.new_state,
            eventData: eventMessage.event,
            prevEntity: eventMessage.event.old_state,
            triggerId: eventMessage.entity_id,
        });
        if (timesDisabled !== this.#timesDisabled) return;

        const statusMessage = `${eventMessage.event.new_state?.state}`;

        if (!condition) {
            this.status.setFailed(statusMessage);
            this.node.send([null, message]);
            return;
        }

        this.status.setSuccess(statusMessage);
        this.node.send([message, null]);
    }
}
