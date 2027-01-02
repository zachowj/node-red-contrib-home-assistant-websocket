import selectn from 'selectn';

import { EntityStateCastType, TypedInputTypes } from '../../const';
import { getServerConfigNode } from '../../helpers/node';
import { isHaBoolean, parseValueToBoolean } from '../../helpers/utils';
import { DeepReadonly, HassEntity } from '../../types/home-assistant';
import { NodeMessage } from '../../types/nodes';
import JSONata from './JSONataService';
import NodeRedContext from './NodeRedContextService';

type TypedInputEntity = DeepReadonly<
    Omit<Partial<HassEntity>, 'state'> & { state?: unknown }
>;

/** Data a controller can hand to typed inputs; every key is read by `getValue`. */
export interface TypedInputProps {
    attributes?: unknown;
    calendarItem?: unknown;
    context?: unknown;
    data?: unknown;
    deviceId?: string | null;
    entity?: TypedInputEntity | null;
    entityId?: string;
    eventData?: unknown;
    headers?: Record<string, unknown>;
    message?: NodeMessage;
    params?: Record<string, unknown>;
    prevEntity?: TypedInputEntity | null;
    previousValue?: unknown;
    results?: unknown;
    timedOut?: boolean;
    triggerId?: string;
    value?: unknown;
}

export type OutputData = Omit<TypedInputProps, 'message'>;

/** Declares the keys a controller always passes (a value may still be undefined). */
export type Provides<K extends keyof OutputData> = {
    [P in K]: OutputData[P];
};

// Types whose value is read straight from a props key (others compute or read config).
type PropBackedTypes = {
    [TypedInputTypes.Attributes]: 'attributes';
    [TypedInputTypes.CalendarItem]: 'calendarItem';
    [TypedInputTypes.Data]: 'data';
    [TypedInputTypes.DeviceId]: 'deviceId';
    [TypedInputTypes.Entity]: 'entity';
    [TypedInputTypes.EntityState]: 'entity';
    [TypedInputTypes.EventData]: 'eventData';
    [TypedInputTypes.Headers]: 'headers';
    [TypedInputTypes.Params]: 'params';
    [TypedInputTypes.PrevEntity]: 'prevEntity';
    [TypedInputTypes.PreviousValue]: 'previousValue';
    [TypedInputTypes.Results]: 'results';
    [TypedInputTypes.TimedOut]: 'timedOut';
    [TypedInputTypes.TimeSinceChangedMs]: 'entity';
    [TypedInputTypes.TriggerId]: 'triggerId';
    [TypedInputTypes.Value]: 'value';
};

const PROP_BACKED_TYPES: PropBackedTypes = {
    [TypedInputTypes.Attributes]: 'attributes',
    [TypedInputTypes.CalendarItem]: 'calendarItem',
    [TypedInputTypes.Data]: 'data',
    [TypedInputTypes.DeviceId]: 'deviceId',
    [TypedInputTypes.Entity]: 'entity',
    [TypedInputTypes.EntityState]: 'entity',
    [TypedInputTypes.EventData]: 'eventData',
    [TypedInputTypes.Headers]: 'headers',
    [TypedInputTypes.Params]: 'params',
    [TypedInputTypes.PrevEntity]: 'prevEntity',
    [TypedInputTypes.PreviousValue]: 'previousValue',
    [TypedInputTypes.Results]: 'results',
    [TypedInputTypes.TimedOut]: 'timedOut',
    [TypedInputTypes.TimeSinceChangedMs]: 'entity',
    [TypedInputTypes.TriggerId]: 'triggerId',
    [TypedInputTypes.Value]: 'value',
};

/** The props key a value type needs, or undefined if it needs none. */
export function getRequiredProp(
    valueType: TypedInputTypes,
): keyof TypedInputProps | undefined {
    return PROP_BACKED_TYPES[valueType as keyof PropBackedTypes];
}

/** Types whose value is the same for every entity of one message. */
const SAME_FOR_EVERY_ENTITY = new Set<TypedInputTypes>([
    TypedInputTypes.Message,
    TypedInputTypes.Flow,
    TypedInputTypes.Global,
    TypedInputTypes.String,
    TypedInputTypes.Number,
    TypedInputTypes.Boolean,
]);

type Lookup = { value: any } | { error: unknown };

export default class TypedInputService {
    readonly #nodeConfig: object;
    readonly #context: NodeRedContext;
    readonly #jsonata: JSONata;
    readonly #haBooleans?: string[];
    readonly #lookups?: Map<string, Lookup>;

    constructor({
        nodeConfig,
        context,
        jsonata,
        haBooleans,
        lookups,
    }: {
        nodeConfig: object;
        context: NodeRedContext;
        jsonata: JSONata;
        haBooleans?: string[];
        /** Keeps the values of one message, see `forMessage`. */
        lookups?: Map<string, Lookup>;
    }) {
        this.#nodeConfig = nodeConfig;
        this.#context = context;
        this.#jsonata = jsonata;
        this.#haBooleans = haBooleans;
        this.#lookups = lookups;
    }

    /**
     * A service for testing many entities against one message: a value that
     * is the same for each of them is looked up on first need and kept, as is
     * the error of looking it up.
     */
    forMessage(jsonata: JSONata) {
        return new TypedInputService({
            nodeConfig: this.#nodeConfig,
            context: this.#context,
            jsonata,
            haBooleans: this.#haBooleans,
            lookups: new Map(),
        });
    }

    async getValue(
        value: string,
        valueType: TypedInputTypes,
        props: TypedInputProps = {},
    ) {
        return this.resolve(value, valueType, props);
    }

    /** `getValue`, with a promise only for a value that is asynchronous. */
    resolve(
        value: string,
        valueType: TypedInputTypes,
        props: TypedInputProps = {},
    ): any {
        if (!this.#lookups || !SAME_FOR_EVERY_ENTITY.has(valueType)) {
            return this.#resolve(value, valueType, props);
        }

        const key = `${valueType}:${value}`;
        let lookup = this.#lookups.get(key);
        if (!lookup) {
            try {
                lookup = { value: this.#resolve(value, valueType, props) };
            } catch (error) {
                lookup = { error };
            }
            this.#lookups.set(key, lookup);
        }
        if ('error' in lookup) throw lookup.error;

        return lookup.value;
    }

    #resolve(
        value: string,
        valueType: TypedInputTypes,
        props: TypedInputProps,
    ): any {
        let val;
        switch (valueType) {
            case TypedInputTypes.Message:
            case TypedInputTypes.Flow:
            case TypedInputTypes.Global:
                val = this.#context.get(valueType, value, props.message);
                break;
            case TypedInputTypes.Enviroment:
                val = this.#context.getEnv(value, props.message);
                break;
            case TypedInputTypes.Boolean:
                val = value === 'true';
                break;
            case TypedInputTypes.JSON:
                try {
                    val = JSON.parse(value);
                } catch (e) {
                    // error parsing
                }
                break;
            case TypedInputTypes.Date:
                val = Date.now();
                break;
            case TypedInputTypes.JSONata:
                // no reason to error just return undefined
                if (value === '') {
                    val = undefined;
                    break;
                }
                val = this.#jsonata.evaluate(value, { ...props });
                break;
            case TypedInputTypes.Number:
                val = Number(value);
                break;
            case TypedInputTypes.None:
                val = undefined;
                break;
            case TypedInputTypes.Config: {
                val = structuredClone(
                    value.length
                        ? selectn(value, this.#nodeConfig)
                        : this.#nodeConfig,
                );
                break;
            }
            case TypedInputTypes.EntityState:
                switch (value) {
                    case EntityStateCastType.Number:
                        val = Number(props.entity?.state);
                        break;
                    case EntityStateCastType.Boolean:
                        val = parseValueToBoolean(props.entity?.state);
                        break;
                    case EntityStateCastType.HA_Boolean:
                        {
                            let haBooleans = this.#haBooleans;
                            if (!haBooleans) {
                                const serverConfigId = selectn(
                                    'server',
                                    this.#nodeConfig,
                                );
                                const serverConfig = getServerConfigNode(
                                    typeof serverConfigId === 'string'
                                        ? serverConfigId
                                        : undefined,
                                );
                                haBooleans = serverConfig?.config.ha_boolean;
                            }
                            val = isHaBoolean(
                                props.entity?.state,
                                haBooleans ?? [],
                            );
                        }
                        break;
                    case EntityStateCastType.String:
                    default: // entity state didn't have a value until version 0.79.0
                        val = props.entity?.state;
                        break;
                }
                break;
            case TypedInputTypes.TimeSinceChangedMs: {
                const lastChanged = props.entity?.last_changed;
                const timestamp = lastChanged
                    ? new Date(lastChanged).getTime()
                    : Number.NaN;
                val = Number.isFinite(timestamp)
                    ? Date.now() - timestamp
                    : undefined;
                break;
            }
            default: {
                const requiredProp = getRequiredProp(valueType);
                val = requiredProp ? props[requiredProp] : value;
            }
        }
        return val;
    }
}
