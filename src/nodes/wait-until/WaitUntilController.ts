import Joi from 'joi';
import { NodeMessage } from 'node-red';
import selectn from 'selectn';

import { IdSelectorType } from '../../common/const';
import InputOutputController, {
    InputOutputControllerOptions,
    InputProperties,
} from '../../common/controllers/InputOutputController';
import InputError from '../../common/errors/InputError';
import {
    inputErrorHandler,
    setTimeoutWithErrorHandling,
} from '../../common/errors/inputErrorHandler';
import ClientEvents from '../../common/events/ClientEvents';
import ComparatorService from '../../common/services/ComparatorService';
import { DataSource } from '../../common/services/InputService';
import JSONataService from '../../common/services/JSONataService';
import { Provides } from '../../common/services/TypedInputService';
import { TypedInputTypes } from '../../const';
import { RED } from '../../globals';
import { entityLookup, renderTemplate } from '../../helpers/mustache';
import {
    getTimeInMilliseconds,
    getWaitStatusText,
    shouldIncludeEvent,
} from '../../helpers/utils';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { DeepReadonly, HassEntity } from '../../types/home-assistant';
import { NodeDone, NodeSend } from '../../types/nodes';
import { WaitUntilNode, WaitUntilNodeProperties, WaitUntilProperties } from '.';

interface WaitUntilControllerConstructor extends InputOutputControllerOptions<
    WaitUntilNode,
    WaitUntilNodeProperties
> {
    comparatorService: ComparatorService;
    clientEvents: ClientEvents;
    homeAssistant: HomeAssistant;
    jsonataService: JSONataService;
}

interface SavedConfig extends Omit<
    WaitUntilProperties,
    'timeoutType' | 'blockInputOverrides' | 'outputProperties'
> {
    send: NodeSend;
    done: NodeDone;
}

// - waiting: waiting for a match or its timeout
// - settling: a match or timeout is building its output. A new input no
//   longer ends the wait, but a reset still can.
// - ended: finished by a match, timeout, reset or new input. Nothing else
//   sends or calls `done` for it.
type WaitState = 'waiting' | 'settling' | 'ended';

// One input's wait
interface Wait {
    config: SavedConfig;
    message: NodeMessage;
    timeoutId?: NodeJS.Timeout;
    state: WaitState;
}

export const resetSchema = Joi.object({
    reset: Joi.any().required(),
}).unknown(true);

export default class WaitUntil extends InputOutputController<
    WaitUntilNode,
    WaitUntilNodeProperties,
    Provides<'entity' | 'timedOut'>
> {
    #comparatorService: ComparatorService;
    #clientEvents: ClientEvents;
    #homeAssistant: HomeAssistant;
    #jsonataService: JSONataService;
    #hasDeprecatedWarned = false;
    #wait?: Wait;
    // Each removes one of the current wait's state listeners
    #stateListenerRemovers: (() => void)[] = [];

    constructor(params: WaitUntilControllerConstructor) {
        super(params);
        this.#comparatorService = params.comparatorService;
        this.#clientEvents = params.clientEvents;
        this.#homeAssistant = params.homeAssistant;
        this.#jsonataService = params.jsonataService;

        this.addOptionalInput(
            'reset',
            resetSchema,
            this.#onResetInput.bind(this),
        );
    }

    #isWaiting(wait: Wait | undefined): wait is Wait {
        return wait?.state === 'waiting';
    }

    // Builds the outcome's output, then sends it unless a reset ended the
    // wait in the meantime. If building the output fails, the wait ends
    // with that error.
    async #finish(
        wait: Wait,
        outcome: 'match' | 'timeout',
        entity?: DeepReadonly<HassEntity>,
    ) {
        try {
            await this.setCustomOutputs(
                this.node.config.outputProperties,
                wait.message,
                { entity, timedOut: outcome === 'timeout' },
            );
        } catch (e) {
            // A reset already completed this input
            if (wait.state === 'ended') return;
            wait.state = 'ended';
            inputErrorHandler(e, {
                done: wait.config.done,
                // A newer wait owns the status
                status: this.#wait === wait ? this.status : undefined,
            });
            return;
        }

        if (wait.state === 'ended') return;
        wait.state = 'ended';

        // A newer wait owns the status
        if (outcome === 'timeout' && this.#wait === wait) {
            this.status.setFailed('ha-wait-until.status.timed_out');
        }
        wait.config.send(
            outcome === 'match' ? [wait.message, null] : [null, wait.message],
        );
        wait.config.done();
    }

    // Completes the wait's input without sending
    #end(wait: Wait) {
        clearTimeout(wait.timeoutId);
        wait.state = 'ended';
        wait.config.done();
    }

    #addStateListener(eventTopic: string) {
        this.#stateListenerRemovers.push(
            this.#clientEvents.addListener(
                eventTopic,
                this.#onEntityChange.bind(this),
            ),
        );
    }

    #removeStateListeners() {
        this.#stateListenerRemovers.forEach((remove) => remove());
        this.#stateListenerRemovers = [];
    }

    #validateAndConvertTimeout(result: unknown): number {
        const timeout = Number(result);

        if (result === null || isNaN(timeout) || timeout < 0) {
            throw new InputError(
                [
                    'ha-wait-until.error.invalid_timeout',
                    { timeout: String(result) },
                ],
                'home-assistant.status.error',
            );
        }

        return timeout;
    }

    async #onEntityChange(evt: {
        event: {
            entity_id: string;
            new_state?: DeepReadonly<HassEntity>;
            old_state?: DeepReadonly<HassEntity>;
        };
    }) {
        const { event } = evt;
        // Capture the wait this event is compared against, so a new input
        // that replaces it while the comparison is pending isn't resolved by it
        const wait = this.#wait;

        if (!this.#isWaiting(wait) || !this.#homeAssistant.isConnected) {
            return;
        }

        const { config, message } = wait;

        // Check if the event should be included
        const valid = Object.entries(config.entities).some(([type, ids]) => {
            return ids?.some((id) =>
                shouldIncludeEvent(event.entity_id, id, type),
            );
        });

        if (!valid) {
            return;
        }

        const result = await this.#comparatorService.getComparatorResult(
            config.comparator,
            config.value,
            selectn(config.property, event.new_state),
            config.valueType,
            {
                message,
                entity: event.new_state,
            },
        );

        if (!result || !this.#isWaiting(wait) || this.#wait !== wait) {
            return;
        }

        wait.state = 'settling';
        clearTimeout(wait.timeoutId);
        this.status.setSuccess('ha-wait-until.status.true');

        await this.#finish(wait, 'match', event.new_state);
    }

    protected async onInput({
        message,
        parsedMessage,
        send,
        done,
    }: InputProperties) {
        const config: SavedConfig = {
            entities: {
                ...parsedMessage.entities.value,
                [IdSelectorType.Entity]: [
                    ...parsedMessage.entities.value[IdSelectorType.Entity],
                ],
            },
            property: parsedMessage.property.value,
            comparator: parsedMessage.comparator.value,
            value: parsedMessage.value.value,
            valueType: parsedMessage.valueType.value,
            timeout: parsedMessage.timeout.value,
            timeoutUnits: parsedMessage.timeoutUnits.value,
            checkCurrentState: parsedMessage.checkCurrentState.value,
            send,
            done,
        };

        // TODO: remove in v1.0
        if (parsedMessage.entityId.source === DataSource.Message) {
            if (!this.#hasDeprecatedWarned) {
                this.#hasDeprecatedWarned = true;
                this.node.warn(
                    RED._('ha-wait-until.error.entity_id_deprecated'),
                );
            }
        }

        if (parsedMessage.entities.source === DataSource.Config) {
            // Render mustache templates in the entity id field when it's from the config
            config.entities[IdSelectorType.Entity] =
                parsedMessage.entities.value[IdSelectorType.Entity].map(
                    (e: string) =>
                        renderTemplate(
                            e,
                            message,
                            this.node.context(),
                            entityLookup(this.#homeAssistant.websocket),
                        ),
                );
        }

        // If the timeout field is jsonata type evaluate the expression and
        // it to timeout
        let timeout = Number(config.timeout);
        if (
            parsedMessage.timeout.source === DataSource.Config &&
            this.node.config.timeoutType === TypedInputTypes.JSONata
        ) {
            timeout = await this.#jsonataService.evaluate(
                parsedMessage.timeout.value,
                {
                    message,
                },
            );
            timeout = this.#validateAndConvertTimeout(timeout);
            config.timeout = timeout.toString();
        }

        // Validate if timeout is a number >= 0
        if (isNaN(timeout) || timeout < 0) {
            throw new InputError(
                ['ha-wait-until.error.invalid_timeout', { timeout }],
                'home-assistant.status.error',
            );
        }

        // Only check current state when filter type is exact. Look it up
        // before replacing the previous wait, so a missing entity leaves that
        // wait's listeners and timeout running.
        let currentStateEvent:
            | {
                  event: {
                      entity_id: string;
                      new_state: DeepReadonly<HassEntity>;
                  };
              }
            | undefined;

        if (
            config.checkCurrentState === true &&
            this.#isSingleEntitySelected()
        ) {
            const entityId = config.entities[IdSelectorType.Entity][0];
            const currentState =
                this.#homeAssistant.websocket.getState(entityId);

            if (!currentState) {
                throw new InputError(
                    ['ha-wait-until.error.entity_not_found', { entityId }],
                    'ha-wait-until.error.not_found',
                );
            }

            currentStateEvent = {
                event: {
                    entity_id: entityId,
                    new_state: currentState,
                },
            };
        }

        const wait: Wait = {
            config,
            message,
            state: 'waiting',
        };

        // Replace the previous wait only once the new input is valid
        const replaced = this.#wait;
        clearTimeout(replaced?.timeoutId);
        this.#removeStateListeners();
        if (
            config.entities[IdSelectorType.Substring].length === 0 &&
            config.entities[IdSelectorType.Regex].length === 0
        ) {
            for (const entity of config.entities[IdSelectorType.Entity]) {
                const eventTopic = `ha_events:state_changed:${entity?.trim()}`;
                this.#addStateListener(eventTopic);
            }
        } else {
            this.#addStateListener('ha_events:state_changed');
        }

        // The new input replaces a wait that is still waiting, so complete that
        // wait's message. A wait whose match or timeout has already started
        // finishes with that outcome instead.
        if (this.#isWaiting(replaced)) {
            this.#end(replaced);
        }

        this.#wait = wait;
        let statusText = 'ha-wait-until.status.waiting';

        if (timeout > 0) {
            statusText = getWaitStatusText(timeout, config.timeoutUnits);
            timeout = getTimeInMilliseconds(timeout, config.timeoutUnits);

            wait.timeoutId = setTimeoutWithErrorHandling(
                () => this.#onTimeout(wait),
                timeout,
                { done, status: this.status },
            );
        }
        this.status.setText(statusText);

        if (currentStateEvent) {
            try {
                await this.#onEntityChange(currentStateEvent);
            } catch (e) {
                // A reset or a newer input already completed this input
                if (!this.#isWaiting(wait) || this.#wait !== wait) return;
                clearTimeout(wait.timeoutId);
                wait.state = 'ended';
                inputErrorHandler(e, {
                    done: wait.config.done,
                    status: this.status,
                });
            }
        }
    }

    async #onTimeout(wait: Wait) {
        if (!this.#isWaiting(wait)) return;
        wait.state = 'settling';

        let state: DeepReadonly<HassEntity> | undefined;
        if (this.#isSingleEntitySelected()) {
            state = this.#homeAssistant.websocket.getState(
                wait.config.entities[IdSelectorType.Entity][0],
            );
        }

        await this.#finish(wait, 'timeout', state);
    }

    protected onClose(removed: boolean, done?: NodeDone): void {
        this.#clientEvents.removeListeners();
        clearTimeout(this.#wait?.timeoutId);
        done?.();
    }

    #onResetInput(): boolean {
        const wait = this.#wait;
        if (wait && wait.state !== 'ended') {
            this.#end(wait);
        }
        this.status.setText('reset');

        return true;
    }

    #isSingleEntitySelected(): boolean {
        return (
            this.node.config.entities[IdSelectorType.Entity].length === 1 &&
            this.node.config.entities[IdSelectorType.Substring].length === 0 &&
            this.node.config.entities[IdSelectorType.Regex].length === 0
        );
    }
}
