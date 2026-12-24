import Joi from 'joi';
import { NodeMessageInFlow } from 'node-red';

import {
    BaseNode,
    NodeDone,
    NodeMessage,
    NodeProperties,
    NodeSend,
} from '../../types/nodes';
import { inputErrorHandler } from '../errors/inputErrorHandler';
import { NodeEvent } from '../events/Events';
import Integration from '../integration/Integration';
import InputService, { ParsedMessage } from '../services/InputService';
import storageService from '../services/StorageService';
import { OutputData } from '../services/TypedInputService';
import OutputController, {
    OutputControllerConstructor,
} from './OutputController';

export interface InputOutputControllerOptions<
    T extends BaseNode,
    C extends NodeProperties,
> extends OutputControllerConstructor<T> {
    inputService: InputService<C>;
    integration?: Integration;
}

export interface InputProperties {
    done: NodeDone;
    message: NodeMessage;
    parsedMessage: ParsedMessage;
    send: NodeSend;
}

type OptionalInputHandler = (
    message: NodeMessageInFlow,
    send: NodeSend,
) => Promise<boolean> | boolean;

interface OptionalInput {
    schema: Joi.ObjectSchema;
    handler: OptionalInputHandler;
}

export default class InputOutputController<
    T extends BaseNode,
    K extends NodeProperties,
    E extends OutputData = OutputData,
> extends OutputController<T, E> {
    #optionalInputs = new Map<string, OptionalInput>();
    // Inputs that arrive before the integration loads run one at a time, in
    // order. Released together, they would race and could reach Home
    // Assistant out of order.
    #integrationQueue?: Promise<void>;
    #queuedInputs = 0;

    protected readonly inputService: InputService<K>;
    protected readonly integration?: Integration;

    constructor(params: InputOutputControllerOptions<T, K>) {
        super(params);
        this.inputService = params.inputService;
        this.integration = params.integration;
        params.node.on(NodeEvent.Input, this.#preOnInput.bind(this));
    }

    async #preOnInput(
        message: NodeMessageInFlow,
        send: NodeSend,
        done: NodeDone,
    ) {
        try {
            const pending = storageService.pending();
            if (pending) await pending;
            if (this.closed) {
                done(new Error('Node closed before storage was ready'));
                return;
            }
        } catch (error) {
            inputErrorHandler(error, { done, status: this.status });
            return;
        }
        // Run optional inputs
        if (this.#optionalInputs.size) {
            for (const [, { schema, handler }] of this.#optionalInputs) {
                let validSchema = false;
                try {
                    validSchema = InputService.validateSchema(schema, message);
                } catch (e) {} // silent fail

                if (validSchema) {
                    try {
                        if (await handler(message, send)) {
                            done();
                            return;
                        }
                    } catch (error) {
                        inputErrorHandler(error, { done, status: this.status });
                        return;
                    }
                }
            }
        }

        const parsedMessage = this.inputService.parse(message);

        if (this.#integrationQueue || this.#isWaitingForIntegration()) {
            this.#queuedInputs++;
            // Once the integration loads, each input sets its own status
            if (this.#isWaitingForIntegration()) {
                this.status.setWaiting([
                    'home-assistant.status.waiting_for_integration',
                    { count: this.#queuedInputs },
                ]);
            }
            const previous =
                this.#integrationQueue ??
                this.integration!.waitForIntegration().then(() => undefined);
            const run = previous.then(() => {
                this.#queuedInputs--;
                return this.#runInput(parsedMessage, message, send, done);
            });
            this.#integrationQueue = run;
            await run;
            if (this.#integrationQueue === run) {
                this.#integrationQueue = undefined;
            }
            return;
        }

        await this.#runInput(parsedMessage, message, send, done);
    }

    /** Whether this node's inputs are held until the integration loads */
    protected get waitsForIntegration(): boolean {
        return true;
    }

    #isWaitingForIntegration(): boolean {
        return (
            this.waitsForIntegration &&
            !!this.integration?.isConnected &&
            !this.integration.isIntegrationLoaded
        );
    }

    async #runInput(
        parsedMessage: ParsedMessage,
        message: NodeMessage,
        send: NodeSend,
        done: NodeDone,
    ) {
        try {
            this.inputService.validate(parsedMessage);

            await this.onInput?.({
                parsedMessage,
                message,
                send,
                done,
            });
        } catch (e) {
            inputErrorHandler(e, { done, status: this.status });
        }
    }

    protected onInput?({
        done,
        message,
        parsedMessage,
        send,
    }: InputProperties): Promise<void>;

    public addOptionalInput(
        key: string,
        schema: Joi.ObjectSchema,
        handler: OptionalInputHandler,
    ) {
        this.#optionalInputs.set(key, {
            schema,
            handler,
        });
    }

    protected removeOptionalInput(key: string) {
        this.#optionalInputs.delete(key);
    }
}
