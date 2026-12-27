import { cloneDeep } from 'lodash';

import { RED } from '../../globals';
import { debugToClient } from '../../helpers/node';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import {
    BaseNode,
    NodeDone,
    NodeMessage,
    OutputProperty,
} from '../../types/nodes';
import { NodeEvent } from '../events/Events';
import JSONataService from '../services/JSONataService';
import NodeRedContextService, {
    isContextLocation,
} from '../services/NodeRedContextService';
import TypedInputService, {
    getRequiredProp,
    OutputData,
} from '../services/TypedInputService';
import Status from '../status/Status';

function cloneValue<T>(value: T): T {
    // Primitives are immutable, objects may be readonly websocket data the user must get a copy of
    if (typeof value !== 'object' || value === null) return value;

    try {
        return structuredClone(value);
    } catch {
        // JSONata results can hold values structuredClone rejects, e.g. functions
        return cloneDeep(value);
    }
}

export interface OutputControllerConstructor<T extends BaseNode> {
    homeAssistant: HomeAssistant;
    jsonataService: JSONataService;
    nodeRedContextService: NodeRedContextService;
    node: T;
    status: Status;
    typedInputService: TypedInputService;
}

export default class OutputController<
    T extends BaseNode = BaseNode,
    E extends OutputData = OutputData,
> {
    protected closed = false;
    protected readonly contextService: NodeRedContextService;
    protected readonly homeAssistant: HomeAssistant;
    protected readonly jsonataService: JSONataService;
    protected readonly node: T;
    protected readonly status: Status;
    protected readonly typedInputService: TypedInputService;

    constructor({
        homeAssistant,
        jsonataService,
        nodeRedContextService,
        node,
        status,
        typedInputService,
    }: OutputControllerConstructor<T>) {
        this.homeAssistant = homeAssistant;
        this.contextService = nodeRedContextService;
        this.jsonataService = jsonataService;
        this.node = node;
        this.status = status;
        this.typedInputService = typedInputService;

        node.on(NodeEvent.Close, this.#preOnClose.bind(this));

        const name = this.node?.config?.name ?? 'undefined';
        node.debug(`instantiated node, name: ${name}`);
    }

    protected onClose?(removed: boolean): void;

    protected debugToClient(message: any | any[]) {
        debugToClient(this.node, message);
    }

    protected async setCustomOutputs(
        properties: OutputProperty[] = [],
        message: NodeMessage,
        extras: E,
    ) {
        for (const item of properties) {
            const requiredProp = getRequiredProp(item.valueType);
            if (requiredProp && !(requiredProp in extras)) {
                this.node.warn(
                    RED._('home-assistant.error.custom_output_value_type', {
                        type: item.propertyType,
                        property: item.property,
                        value_type: item.valueType,
                    }),
                );
            }

            const value = await this.typedInputService.getValue(
                item.value,
                item.valueType,
                {
                    message,
                    ...extras,
                },
            );

            try {
                this.contextService.set(
                    isContextLocation(item.valueType)
                        ? value
                        : cloneValue(value),
                    item.propertyType,
                    item.property,
                    message,
                );
            } catch (e) {
                this.node.warn(
                    RED._('home-assistant.error.custom_output', {
                        type: item.propertyType,
                        property: item.property,
                        error: String(e),
                    }),
                );
            }
        }
    }

    #preOnClose(removed: boolean, done: NodeDone) {
        this.closed = true;
        this.node.debug(
            `closing node. Reason: ${
                removed ? 'node deleted' : 'node re-deployed'
            }`,
        );
        try {
            this.onClose?.(removed);
            done();
        } catch (e) {
            if (e instanceof Error) {
                done(e);
            } else {
                done(new Error(e as string));
            }
        }
    }
}
