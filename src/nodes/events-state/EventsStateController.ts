import { HassEntityStates } from 'home-assistant-js-websocket';

import { evaluateConditions } from '../../common/conditions/evaluateConditions';
import { hasConditions } from '../../common/conditions/hasConditions';
import ExposeAsMixin from '../../common/controllers/ExposeAsMixin';
import OutputController, {
    OutputControllerConstructor,
} from '../../common/controllers/OutputController';
import ConfigError from '../../common/errors/ConfigError';
import KeyedSerialQueue from '../../common/KeyedSerialQueue';
import { Provides } from '../../common/services/TypedInputService';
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
    haBooleans: string[];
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
    #haBooleans: string[];
    // Events for the same entity are processed one at a time, in arrival
    // order, so an older event can never undo the timer of a newer one.
    #entityQueue = new KeyedSerialQueue();
    #topics: Record<string, EntityTimer> = {};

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

    public async onHaEventsStateChanged(
        evt: DeepReadonly<HassStateChangedEvent>,
        runAll = false,
    ): Promise<void> {
        if (
            this.isEnabled === false ||
            !this.homeAssistant.isHomeAssistantRunning ||
            !this.#isEventValid(evt)
        ) {
            return;
        }

        return this.#entityQueue.enqueue(evt.entity_id, () =>
            this.#handleStateChanged(evt, runAll),
        );
    }

    async #handleStateChanged(
        evt: DeepReadonly<HassStateChangedEvent>,
        runAll: boolean,
    ) {
        const config = this.node.config;
        const entityId = evt.entity_id;
        const oldEntity = evt.event.old_state;
        const newEntity = evt.event.new_state;
        const oldState = oldEntity?.state;
        const newState = newEntity?.state;

        // Output only on state change
        if (
            runAll === false &&
            config.outputOnlyOnStateChange === true &&
            oldState === newState
        ) {
            return;
        }

        const passed = await evaluateConditions(config.conditions, {
            node: this.node,
            entity: newEntity,
            prevEntity: oldEntity,
            getState: (id) => this.homeAssistant.websocket.getState(id),
            haBooleans: this.#haBooleans,
            jsonataService: this.jsonataService,
            typedInputService: this.typedInputService,
        });

        // Track multiple entity ids
        this.#topics[entityId] = this.#topics[entityId] || { active: false };

        const timer = await this.#getTimerValue();

        const validTimer = timer > 0;

        if (validTimer) {
            if (
                // The state hasn't changed, so a timer should already be running
                oldState === newState ||
                // Don't run timers for on connection updates
                runAll ||
                // The conditions still pass, so leave the running timer alone
                (hasConditions(config.conditions) &&
                    passed &&
                    this.#topics[entityId].active)
            ) {
                return;
            }

            if (!passed) {
                this.#topics[entityId].active = false;
            }
        }

        clearTimeout(this.#topics[entityId].timeoutId);

        if (!validTimer || !passed) {
            this.#topics[entityId].timeoutId = undefined;
            await this.output(evt, passed);
            return;
        }

        const statusText = getWaitStatusText(timer, this.node.config.forUnits);
        const timeout = getTimeInMilliseconds(timer, this.node.config.forUnits);

        this.status.setText(statusText);

        const topic: EntityTimer = { active: true };
        topic.timeoutId = setTimeout(() => {
            topic.timeoutId = undefined;
            this.#entityQueue.enqueue(entityId, async () => {
                // A newer event, queued before this output, may have replaced
                // or cancelled this timer
                if (this.#topics[entityId] !== topic || !topic.active) return;
                await this.output(evt, passed);
            });
        }, timeout);
        this.#topics[entityId] = topic;
    }

    protected onClose() {
        for (const topic of Object.values(this.#topics)) {
            clearTimeout(topic.timeoutId);
            topic.timeoutId = undefined;
            topic.active = false;
        }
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

        if (!condition) {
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
