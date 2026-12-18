import { HassServiceTarget } from 'home-assistant-js-websocket';
import selectn from 'selectn';

import InputOutputController, {
    InputProperties,
} from '../../common/controllers/InputOutputController';
import InputError from '../../common/errors/InputError';
import NoConnectionError from '../../common/errors/NoConnectionError';
import { DataSource } from '../../common/services/InputService';
import { Provides } from '../../common/services/TypedInputService';
import { TypedInputTypes } from '../../const';
import { RED } from '../../globals';
import { entityLookup, generateRenderTemplate } from '../../helpers/mustache';
import { isNodeRedEnvVar } from '../../helpers/utils';
import { NodeMessage } from '../../types/nodes';
import { ActionNode, ActionNodeProperties } from '.';
import { ActionCallSources, buildActionCall } from './buildActionCall';
import { Queue, QueueItem } from './const';
import { FIXED_VALUE, ServiceField } from './shared';

export default class ActionController extends InputOutputController<
    ActionNode,
    ActionNodeProperties,
    Provides<'data' | 'results' | 'context'>
> {
    #queue: QueueItem[] = [];
    #hasDeprecatedWarned = false;
    #hasDeprecatedWarnedTargetEntityId = false;
    #warnedMissingFields = new Set<string>();

    protected async onInput({
        message,
        parsedMessage,
        send,
        done,
    }: InputProperties) {
        if (
            !this.homeAssistant.websocket.isConnected &&
            this.node.config.queue === Queue.None
        ) {
            throw new NoConnectionError();
        }

        const render = generateRenderTemplate(
            message,
            this.node.context(),
            entityLookup(this.homeAssistant.websocket),
        );

        let action: string = parsedMessage.action.value;
        // TODO: Remove in version 1.0
        if (parsedMessage.action.source === DataSource.Transformed) {
            if (!this.#hasDeprecatedWarned) {
                this.#hasDeprecatedWarned = true;
                this.node.warn(
                    RED._('ha-action.error.domain_service_deprecated'),
                );
            }
        } else if (parsedMessage.action.source === DataSource.Config) {
            action = render(action);
        }

        const [domain, service] = action.toLowerCase().split('.');
        if (!domain || !service) {
            throw new InputError([
                'ha-action.error.invalid_action_format',
                { action },
            ]);
        }
        const sources = await this.#collectSources(
            message,
            render,
            parsedMessage.target.value,
        );
        const serviceDefinition = this.homeAssistant.websocket.getServices()[
            domain
        ]?.[service] as { fields?: Record<string, ServiceField> } | undefined;
        const call = buildActionCall(sources, serviceDefinition);
        const { target } = call;
        const mergedData = call.data;

        if (
            call.movedEntityIdToData &&
            !this.#hasDeprecatedWarnedTargetEntityId
        ) {
            this.#hasDeprecatedWarnedTargetEntityId = true;
            this.node.warn(RED._('ha-action.error.entity_id_target_data'));
        }
        this.#warnMissingFields(`${domain}.${service}`, call.missingRequired);

        const queueItem: QueueItem = {
            domain,
            service,
            data: Object.keys(mergedData).length ? mergedData : undefined,
            target,
            message,
            done,
            send,
        };

        if (!this.homeAssistant.isConnected) {
            switch (this.node.config.queue) {
                case Queue.First:
                    if (this.#queue.length === 0) {
                        this.#queue = [queueItem];
                    }
                    break;
                case Queue.All:
                    this.#queue.push(queueItem);
                    break;
                case Queue.Last:
                    this.#queue = [queueItem];
                    break;
            }
            this.node.debug(
                `Queueing: ${JSON.stringify({
                    domain,
                    service,
                    target,
                    data: mergedData,
                })}`,
            );
            this.status.setText(`${this.#queue.length} queued`);
            return;
        }

        await this.#processInput(queueItem);
    }

    public async onClientReady() {
        while (this.#queue.length) {
            const item = this.#queue.pop();
            if (item) {
                await this.#processInput(item);
            }
        }
    }

    /**
     * Parses a JSON string into an object.
     *
     * @param data - The JSON string to parse.
     * @returns The parsed object.
     * @throws {InputError} If the JSON string is invalid.
     */
    #parseJSON(data: string) {
        try {
            return JSON.parse(data);
        } catch (e) {
            throw new InputError([
                'ha-action.error.invalid_json',
                { json: data },
            ]);
        }
    }

    /**
     * Resolves each stored action field with the incoming message. Fixed
     * values are used as stored, other sources go through the typed input
     * service. `undefined` and `null` results are omitted. Keys are literal.
     */
    async #resolveActionFields(message: NodeMessage) {
        const resolved: Record<string, unknown> = {};
        const fields = this.node.config.actionFields ?? {};

        for (const [name, field] of Object.entries(fields)) {
            let value: unknown;
            try {
                value =
                    field.type === FIXED_VALUE
                        ? field.value
                        : await this.typedInputService.getValue(
                              String(field.value ?? ''),
                              field.type,
                              { message },
                          );
            } catch (e) {
                throw new InputError([
                    'ha-action.error.field_read_failed',
                    {
                        field: name,
                        error: e instanceof Error ? e.message : String(e),
                    },
                ]);
            }
            if (value === undefined || value === null) continue;
            resolved[name] = value;
        }

        return resolved;
    }

    /**
     * Warns, once per action and field, about each required field the call
     * lacks. It never blocks the call: Home Assistant validates it and answers
     * with its own error.
     */
    #warnMissingFields(action: string, fields: string[]) {
        for (const field of fields) {
            const key = `${action}.${field}`;
            if (this.#warnedMissingFields.has(key)) continue;
            this.#warnedMissingFields.add(key);
            this.node.warn(RED._('ha-action.error.required_field', { field }));
        }
    }

    /**
     * Resolves everything the call is built from: action fields, the data
     * property (JSONata or JSON), the merge context, `msg.payload.data` and
     * the targets. Only this reads the message and the services; the merging
     * is `buildActionCall`.
     */
    async #collectSources(
        message: NodeMessage,
        render: (template: string, altTags?: boolean) => string,
        payloadTarget: HassServiceTarget,
    ): Promise<ActionCallSources> {
        let data: unknown;
        if (this.node.config.data.length) {
            switch (this.node.config.dataType) {
                case TypedInputTypes.JSONata:
                    data = await this.jsonataService.evaluate(
                        this.node.config.data,
                        { message },
                    );
                    break;
                case TypedInputTypes.JSON:
                    data = this.#parseJSON(
                        render(
                            this.node.config.data,
                            this.node.config.mustacheAltTags,
                        ),
                    );
                    break;
            }
        }

        let globalContext: unknown;
        let flowContext: unknown;
        if (this.node.config.mergeContext) {
            const ctx = this.node.context();
            flowContext = ctx.flow.get(this.node.config.mergeContext);
            globalContext = ctx.global.get(this.node.config.mergeContext);
        }

        return {
            fields: await this.#resolveActionFields(message),
            data,
            globalContext,
            flowContext,
            payloadData: this.node.config.blockInputOverrides
                ? undefined
                : selectn('payload.data', message),
            configTarget: this.#getConfigTarget(message),
            payloadTarget: payloadTarget as Record<string, unknown>,
        };
    }

    /**
     * The targets set in the node, with templates and env vars rendered.
     * An empty list is left out so the message can still set that target.
     */
    #getConfigTarget(message: NodeMessage) {
        const render = generateRenderTemplate(
            message,
            this.node.context(),
            entityLookup(this.homeAssistant.websocket),
        );

        const map: Record<string, string> = {
            floorId: 'floor_id',
            areaId: 'area_id',
            deviceId: 'device_id',
            entityId: 'entity_id',
            labelId: 'label_id',
        };
        const configTarget: Record<string, any> = {};

        for (const key in map) {
            const prop = map[key];
            const target = this.node.config[
                key as keyof ActionNodeProperties
            ] as string[];
            configTarget[prop] = target ? [...target] : undefined;
            if (Array.isArray(configTarget[prop])) {
                // If length is 0 set it to undefined so the target can be overridden from the data field
                if (configTarget[prop].length === 0) {
                    configTarget[prop] = undefined;
                } else {
                    // Render env vars or mustache templates
                    configTarget[prop].forEach(
                        (target: string, index: number) => {
                            configTarget[prop][index] = isNodeRedEnvVar(target)
                                ? RED.util.evaluateNodeProperty(
                                      target,
                                      'env',
                                      this.node,
                                      message,
                                  )
                                : render(target);
                        },
                    );
                    // If prop has a length of 1 convert it to a string
                    if (configTarget[prop].length === 1) {
                        configTarget[prop] = configTarget[prop][0];
                    }
                }
            } else if (configTarget[prop] !== undefined) {
                configTarget[prop] = render(configTarget[prop]);
                if (prop === 'entity_id') {
                    // Convert possible comma delimited list to array
                    configTarget.entity_id = configTarget.entity_id.reduce(
                        (acc: string[], curr: string) =>
                            acc.concat(
                                curr.indexOf(',')
                                    ? curr.split(',').map((e) => e.trim())
                                    : curr,
                            ),
                        [],
                    );
                }
            }
        }
        return configTarget;
    }

    async #processInput(queueItem: QueueItem) {
        const { domain, service, data, message, target, done, send } =
            queueItem;

        this.status.setSending();
        const debug = { domain, service, target, data };
        this.debugToClient(debug);
        this.node.debug(`Calling Service: ${JSON.stringify(debug)}`);
        const response = await this.homeAssistant.websocket.callService(
            domain,
            service,
            data,
            target,
        );

        this.status.setSuccess([
            'ha-action.status.action_called',
            { domain, service },
        ]);

        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                data: {
                    domain,
                    service,
                    data,
                    target,
                },
                results: response?.response,
                context: response?.context,
            },
        );

        send(message);
        done();
    }
}
