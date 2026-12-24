import { cloneDeep } from 'lodash';

import { ValueIntegrationMode } from '../../const';
import { EntityConfigNode } from '../../nodes/entity-config';
import InputOutputController, {
    InputOutputControllerOptions,
    InputProperties,
} from '../controllers/InputOutputController';
import InputError from '../errors/InputError';
import { IntegrationEvent } from '../integration/Integration';
import { Provides } from '../services/TypedInputService';
import {
    StoredValue,
    ValueChange,
    ValueEntityIntegration,
    ValueEntityModuleNode,
    ValueEntityModuleProperties,
} from './ValueRule';

export type ValueEntityControllerOptions<
    T extends ValueEntityModuleNode = ValueEntityModuleNode,
    P extends ValueEntityModuleProperties = ValueEntityModuleProperties,
> = InputOutputControllerOptions<T, P>;

/**
 * Get and Set modes of a value entity node. The module owns Get; each node
 * family supplies Set by implementing `onSet`.
 */
export default abstract class ValueEntityController<
    T extends ValueEntityModuleNode = ValueEntityModuleNode,
    P extends ValueEntityModuleProperties = ValueEntityModuleProperties,
> extends InputOutputController<
    T,
    P,
    Provides<'value' | 'previousValue' | 'attributes'> | Provides<'data'>
> {
    declare protected readonly integration?: ValueEntityIntegration;
    readonly #entityConfigNode?: EntityConfigNode;

    constructor(props: ValueEntityControllerOptions<T, P>) {
        super(props);
        this.#entityConfigNode = this.integration?.getEntityConfigNode();
    }

    /** Locale key for the node's "mode not supported" error */
    protected abstract readonly modeNotSupportedKey: string;

    protected abstract onSet(props: InputProperties): Promise<void>;

    /**
     * The stored value of the entity, shared by all its nodes. A copy, so a
     * flow that changes a message doesn't change it.
     */
    protected lastValue(): StoredValue {
        return cloneDeep(
            (this.#entityConfigNode?.state?.getLastPayload() as
                StoredValue | undefined) ?? {},
        );
    }

    /** Send a value change to the Listen nodes of this entity */
    protected emitValueChange(...change: ValueChange) {
        this.#entityConfigNode?.emit(IntegrationEvent.ValueChange, ...change);
    }

    async #onGet({ done, message, send }: InputProperties) {
        const { state: value, attributes } = this.lastValue();

        this.status.setSuccess(value === undefined ? undefined : String(value));
        await this.setCustomOutputs(
            this.node.config.outputProperties,
            message,
            {
                value,
                previousValue: undefined,
                attributes,
            },
        );

        send(message);
        done();
    }

    protected async onInput(props: InputProperties) {
        if (this.node.config.mode === ValueIntegrationMode.Get) {
            await this.#onGet(props);
        } else if (this.node.config.mode === ValueIntegrationMode.Set) {
            await this.onSet(props);
        } else {
            throw new InputError(
                this.modeNotSupportedKey,
                'home-assistant.status.error',
            );
        }
    }
}
