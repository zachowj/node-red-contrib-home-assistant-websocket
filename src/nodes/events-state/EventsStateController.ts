import { HassEntityStates } from 'home-assistant-js-websocket';

import ExposeAsMixin from '../../common/controllers/ExposeAsMixin';
import OutputController, {
    OutputControllerConstructor,
} from '../../common/controllers/OutputController';
import ConfigError from '../../common/errors/ConfigError';
import ComparatorService from '../../common/services/ComparatorService';
import { Provides } from '../../common/services/TypedInputService';
import TransformState from '../../common/TransformState';
import {
    getTimeInMilliseconds,
    getWaitStatusText,
    shouldIncludeEvent,
} from '../../helpers/utils';
import {
    DeepReadonly,
    HassStateChangedEvent,
} from '../../types/home-assistant';
import { NodeMessage } from '../../types/nodes';
import { EventsStateNode } from '.';

interface EventsStateNodeConstructor extends OutputControllerConstructor<EventsStateNode> {
    comparatorService: ComparatorService;
    transformState: TransformState;
}

interface EntityTimer {
    active: boolean;
    timeoutId?: NodeJS.Timeout;
}

enum State {
    Unknown = 'unknown',
    Unavailable = 'unavailable',
}

const ExposeAsController = ExposeAsMixin(
    OutputController<
        EventsStateNode,
        Provides<'entity' | 'eventData' | 'prevEntity' | 'triggerId'>
    >,
);
export default class EventsStateController extends ExposeAsController {
    #comparatorService: ComparatorService;
    // Events for the same entity are processed one at a time, in arrival
    // order, so an older event can never undo the timer of a newer one.
    #entityQueues = new Map<string, Promise<void>>();
    #topics: Record<string, EntityTimer> = {};

    #transformState: TransformState;

    constructor(props: EventsStateNodeConstructor) {
        super(props);
        this.#comparatorService = props.comparatorService;
        this.#transformState = props.transformState;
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

        const valid = Object.entries(this.node.config.entities).some(
            ([type, ids]) => {
                return ids?.some((id) =>
                    shouldIncludeEvent(evt.entity_id, id, type),
                );
            },
        );

        if (!valid) {
            return false;
        }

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

    public onHaEventsStateChanged(
        evt: DeepReadonly<HassStateChangedEvent>,
        runAll = false,
    ): Promise<void> {
        if (
            this.isEnabled === false ||
            !this.homeAssistant.isHomeAssistantRunning ||
            !this.#isEventValid(evt)
        ) {
            return Promise.resolve();
        }

        return this.#enqueue(evt.entity_id, () =>
            this.#handleStateChanged(evt, runAll),
        );
    }

    #enqueue(entityId: string, task: () => Promise<void>): Promise<void> {
        const previous = this.#entityQueues.get(entityId) ?? Promise.resolve();
        const result = previous.then(task);
        // Keep the queue going when a task fails; the caller still gets the error
        const settled = result.catch(() => undefined);
        this.#entityQueues.set(entityId, settled);
        settled.then(() => {
            if (this.#entityQueues.get(entityId) === settled) {
                this.#entityQueues.delete(entityId);
            }
        });

        return result;
    }

    async #handleStateChanged(
        evt: DeepReadonly<HassStateChangedEvent>,
        runAll: boolean,
    ) {
        const config = this.node.config;
        const entityId = evt.entity_id;
        const oldEntity = evt.event.old_state;
        const newEntity = evt.event.new_state;
        const oldState = oldEntity
            ? this.#transformState.transform(
                  config.stateType,
                  oldEntity.state as string,
              )
            : undefined;
        const newState = newEntity
            ? this.#transformState.transform(
                  config.stateType,
                  newEntity.state as string,
              )
            : undefined;

        // Output only on state change
        if (
            runAll === false &&
            config.outputOnlyOnStateChange === true &&
            oldState === newState
        ) {
            return;
        }

        // Get if state condition
        const isIfState = await this.#comparatorService.getComparatorResult(
            config.ifStateOperator,
            config.ifState,
            newState,
            config.ifStateType,
            {
                entity: newEntity ?? undefined,
                prevEntity: oldEntity ?? undefined,
            },
        );

        // Track multiple entity ids
        this.#topics[entityId] = this.#topics[entityId] || { active: false };

        const timer = await this.#getTimerValue();

        const validTimer = timer > 0;

        if (validTimer) {
            if (
                // If the ifState is not used and prev and current state are the same return because timer should already be running
                oldState === newState ||
                // Don't run timers for on connection updates
                runAll ||
                // Timer already active and ifState is still true turn don't update
                (config.ifState && isIfState && this.#topics[entityId].active)
            ) {
                return;
            }

            if (config.ifState && !isIfState) {
                this.#topics[entityId].active = false;
            }
        }

        clearTimeout(this.#topics[entityId].timeoutId);

        if (!validTimer || (config.ifState && !isIfState)) {
            this.#topics[entityId].timeoutId = undefined;
            await this.output(evt, isIfState);
            return;
        }

        const statusText = getWaitStatusText(timer, this.node.config.forUnits);
        const timeout = getTimeInMilliseconds(timer, this.node.config.forUnits);

        this.status.setText(statusText);

        const topic: EntityTimer = { active: true };
        topic.timeoutId = setTimeout(() => {
            topic.timeoutId = undefined;
            this.#enqueue(entityId, async () => {
                // A newer event, queued before this output, may have replaced
                // or cancelled this timer
                if (this.#topics[entityId] !== topic || !topic.active) return;
                await this.output(evt, isIfState);
            });
        }, timeout);
        this.#topics[entityId] = topic;
    }

    async output(
        eventMessage: DeepReadonly<HassStateChangedEvent>,
        condition: boolean,
    ) {
        const config = this.node.config;
        const message: NodeMessage = {};
        await this.setCustomOutputs(config.outputProperties, message, {
            entity: eventMessage.event.new_state,
            eventData: eventMessage.event,
            prevEntity: eventMessage.event.old_state,
            triggerId: eventMessage.entity_id,
        });

        const statusMessage = `${eventMessage.event.new_state?.state}`;

        if ((config.ifState || config.ifStateType === 'habool') && !condition) {
            this.status.setFailed(statusMessage);
            this.node.send([null, message]);
            return;
        }

        this.status.setSuccess(statusMessage);
        this.node.send([message, null]);
    }

    public onDeploy() {
        const entities = this.homeAssistant.websocket.getStates();
        this.onStatesLoaded(entities);
    }

    onStatesLoaded(entities: HassEntityStates) {
        if (!this.isEnabled) return;

        for (const entityId in entities) {
            const eventMessage = {
                event_type: 'state_changed',
                entity_id: entityId,
                event: {
                    entity_id: entityId,
                    old_state: entities[entityId],
                    new_state: entities[entityId],
                },
            };

            this.onHaEventsStateChanged(
                eventMessage as HassStateChangedEvent,
                true,
            );
        }
    }
}
