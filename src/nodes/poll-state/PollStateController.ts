import { evaluateConditions } from '../../common/conditions/evaluateConditions';
import { getConditionEntityIds } from '../../common/conditions/getConditionEntityIds';
import ExposeAsMixin from '../../common/controllers/ExposeAsMixin';
import OutputController, {
    OutputControllerConstructor,
} from '../../common/controllers/OutputController';
import ConfigError from '../../common/errors/ConfigError';
import { getErrorData } from '../../common/errors/inputErrorHandler';
import { Provides } from '../../common/services/TypedInputService';
import { TypedInputTypes } from '../../const';
import { RED } from '../../globals';
import { getTimeInMilliseconds } from '../../helpers/utils';
import { NodeMessage } from '../../types/nodes';
import { PollStateNode } from '.';

interface PollStateNodeConstructor extends OutputControllerConstructor<PollStateNode> {
    haBooleans: string[];
}

// Polling reads cached states, so anything faster only floods the flow
const MIN_INTERVAL_MS = 1_000;

const ExposeAsController = ExposeAsMixin(
    OutputController<PollStateNode, Provides<'entity' | 'triggerId'>>,
);
export default class PollStateController extends ExposeAsController {
    #haBooleans: string[];
    #timer: NodeJS.Timeout | undefined;
    #updateinterval?: number;

    constructor(props: PollStateNodeConstructor) {
        super(props);
        this.#haBooleans = props.haBooleans;
    }

    async #getInterval() {
        let interval = this.node.config.updateInterval || '0';
        if (this.node.config.updateIntervalType === TypedInputTypes.JSONata) {
            interval = await this.jsonataService.evaluate(interval);
        }

        const intervalMs = getTimeInMilliseconds(
            Number(interval),
            this.node.config.updateIntervalUnits,
        );
        if (isNaN(intervalMs)) {
            throw new ConfigError([
                'poll-state.error.interval_not_a_number',
                { interval },
            ]);
        }
        if (intervalMs < MIN_INTERVAL_MS) {
            this.node.warn(
                RED._('poll-state.error.interval_too_short', {
                    interval,
                    units: this.node.config.updateIntervalUnits,
                }),
            );
            return MIN_INTERVAL_MS;
        }

        return Number(intervalMs);
    }

    protected onClose(): void {
        if (this.#timer) {
            clearInterval(this.#timer);
            this.#timer = undefined;
        }
    }

    public async onTimer() {
        if (this.isEnabled === false) {
            return;
        }

        const state = this.homeAssistant.websocket.getState(
            this.node.config.entityId,
        );
        if (!state) {
            // While Home Assistant is restarting or reconnecting, entities may
            // not be loaded yet, so skip this tick instead of reporting a
            // missing entity.
            if (!this.homeAssistant.isHomeAssistantRunning) {
                return;
            }
            throw new ConfigError([
                'poll-state.error.entity_id_not_found',
                { entity_id: this.node.config.entityId },
            ]);
        }

        const entity = state;

        // Skipped rather than evaluated, so the evaluator's one missing-entity
        // warning is kept for an entity that is really missing
        if (
            !this.homeAssistant.isHomeAssistantRunning &&
            getConditionEntityIds(this.node.config.conditions).some(
                (id) => !this.homeAssistant.websocket.getState(id),
            )
        ) {
            return;
        }

        const passed = await evaluateConditions(this.node.config.conditions, {
            node: this.node,
            entity,
            getState: (id) => this.homeAssistant.websocket.getState(id),
            haBooleans: this.#haBooleans,
            jsonataService: this.jsonataService,
            typedInputService: this.typedInputService,
        });

        const message: NodeMessage = {};
        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                entity,
                triggerId: this.node.config.entityId,
            },
        );

        const statusMessage = `${entity.state}`;

        if (!passed) {
            this.status.setFailed(statusMessage);
            this.node.send([null, message]);
            return;
        }

        this.status.setSuccess(statusMessage);
        this.node.send([message, null]);
    }

    public async onIntervalUpdate() {
        const interval = await this.#getInterval();
        // create new timer if interval changed
        if (interval !== this.#updateinterval) {
            clearInterval(this.#timer);
            this.#updateinterval = interval;
            this.#timer = setInterval(async () => {
                await this.onTimer().catch((e) => {
                    const { error, statusMessage } = getErrorData(e);
                    this.status.setError(statusMessage);
                    this.node.error(error);
                });
            }, this.#updateinterval);
        }
    }
}
