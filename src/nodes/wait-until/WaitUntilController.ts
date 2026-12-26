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
import type { WatchedEntitiesConfig } from '../../common/watchedEntities/types';
import WatchedEntities from '../../common/watchedEntities/WatchedEntities';
import { TypedInputTypes } from '../../const';
import { RED } from '../../globals';
import { entityLookup, renderTemplate } from '../../helpers/mustache';
import { getTimeInMilliseconds, getWaitStatusText } from '../../helpers/utils';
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
    'entities' | 'timeoutType' | 'blockInputOverrides' | 'outputProperties'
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
    entities: WatchedEntities;
    // Removes the wait's state listeners
    stopWatching: () => void;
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

    #createWatchedEntities(config: WatchedEntitiesConfig): WatchedEntities {
        const entities = new WatchedEntities(config);

        if (entities.invalidRegexes.length > 0) {
            throw new InputError(
                [
                    'home-assistant.error.invalid_regex',
                    { regex: entities.invalidRegexes.join(', ') },
                ],
                'home-assistant.status.error',
            );
        }
        if (entities.isEmpty) {
            throw new InputError(
                'ha-wait-until.error.no_entities_provided',
                'home-assistant.status.error',
            );
        }

        return entities;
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

    async #onEntityChange(wait: Wait, entity?: DeepReadonly<HassEntity>) {
        if (!this.#isWaiting(wait) || !this.#homeAssistant.isConnected) {
            return;
        }

        const { config, message } = wait;

        const result = await this.#comparatorService.getComparatorResult(
            config.comparator,
            config.value,
            selectn(config.property, entity),
            config.valueType,
            {
                message,
                entity,
            },
        );

        if (!result || !this.#isWaiting(wait) || this.#wait !== wait) {
            return;
        }

        wait.state = 'settling';
        clearTimeout(wait.timeoutId);
        this.status.setSuccess('ha-wait-until.status.true');

        await this.#finish(wait, 'match', entity);
    }

    protected async onInput({
        message,
        parsedMessage,
        send,
        done,
    }: InputProperties) {
        const config: SavedConfig = {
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

        let entitiesConfig: WatchedEntitiesConfig =
            parsedMessage.entities.value;
        if (parsedMessage.entities.source === DataSource.Config) {
            // Render mustache templates in the entity id field when it's from the config
            entitiesConfig = {
                ...entitiesConfig,
                [IdSelectorType.Entity]: entitiesConfig[
                    IdSelectorType.Entity
                ].map((e) =>
                    renderTemplate(
                        e,
                        message,
                        this.node.context(),
                        entityLookup(this.#homeAssistant.websocket),
                    ),
                ),
            };
        }
        const entities = this.#createWatchedEntities(entitiesConfig);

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

        // Only check current state when waiting for a single entity. Look it
        // up before replacing the previous wait, so a missing entity leaves
        // that wait's listeners and timeout running.
        let currentState: DeepReadonly<HassEntity> | undefined;
        const { singleEntityId } = entities;

        if (config.checkCurrentState === true && singleEntityId) {
            currentState =
                this.#homeAssistant.websocket.getState(singleEntityId);

            if (!currentState) {
                throw new InputError(
                    [
                        'ha-wait-until.error.entity_not_found',
                        { entityId: singleEntityId },
                    ],
                    'ha-wait-until.error.not_found',
                );
            }
        }

        const wait: Wait = {
            config,
            message,
            entities,
            stopWatching: entities.watch(this.#clientEvents, ({ event }) =>
                this.#onEntityChange(wait, event.new_state ?? undefined),
            ),
            state: 'waiting',
        };

        // Replace the previous wait only once the new input is valid
        const replaced = this.#wait;
        clearTimeout(replaced?.timeoutId);
        replaced?.stopWatching();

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

        if (currentState) {
            try {
                await this.#onEntityChange(wait, currentState);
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

        const { singleEntityId } = wait.entities;
        const entity = singleEntityId
            ? this.#homeAssistant.websocket.getState(singleEntityId)
            : undefined;

        await this.#finish(wait, 'timeout', entity);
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
}
