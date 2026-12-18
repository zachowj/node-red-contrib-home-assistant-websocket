import InputError from '../../common/errors/InputError';
import { requiredFieldNames, type ServiceField } from './shared';

type Data = Record<string, unknown>;

/** Every source of one action call, already resolved for the message. */
export interface ActionCallSources {
    fields?: Data;
    data?: unknown;
    globalContext?: unknown;
    flowContext?: unknown;
    payloadData?: unknown;
    /** Targets of the config, templates already rendered. */
    configTarget?: Data;
    /** `msg.payload.target`. */
    payloadTarget?: Data;
}

/** The part of Home Assistant's description of the action this needs. */
export interface ServiceDefinition {
    fields?: Record<string, ServiceField>;
}

export interface ActionCall {
    data: Data;
    target: Data;
    missingRequired: string[];
    movedEntityIdToData: boolean;
}

const isPlainObject = (value: unknown): value is Data =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** `undefined` and `null` are an empty source; anything else must be an object. */
function requireObject(value: unknown, source: string): Data {
    if (value === undefined || value === null) return {};
    if (!isPlainObject(value)) {
        throw new InputError([
            'ha-action.error.invalid_data_source',
            { source },
        ]);
    }
    return value;
}

/** Context is shared with other nodes, so a value that isn't an object is skipped. */
const objectOrEmpty = (value: unknown): Data =>
    isPlainObject(value) ? value : {};

export function buildActionCall(
    sources: ActionCallSources,
    service?: ServiceDefinition,
): ActionCall {
    const data: Data = {
        ...sources.fields,
        ...requireObject(sources.data, 'data'),
        ...objectOrEmpty(sources.globalContext),
        ...objectOrEmpty(sources.flowContext),
        ...requireObject(sources.payloadData, 'msg.payload.data'),
    };

    // A target type set in the message replaces the configured one. Lists are
    // not combined, and undefined leaves the configured one in place
    const target: Data = { ...sources.configTarget };
    for (const [key, value] of Object.entries(sources.payloadTarget ?? {})) {
        if (value !== undefined) target[key] = value;
    }
    for (const key of Object.keys(target)) {
        if (target[key] === undefined) delete target[key];
    }

    // TODO: Remove in version 1.0 - entity_id belongs in the data field of an
    // action that lists it as a field, not in the target
    let movedEntityIdToData = false;
    if (
        typeof target.entity_id === 'string' &&
        service?.fields?.entity_id !== undefined &&
        !data.entity_id
    ) {
        data.entity_id = target.entity_id;
        delete target.entity_id;
        movedEntityIdToData = true;
    }

    const present = { ...target, ...data };
    const missingRequired = service?.fields
        ? requiredFieldNames(service.fields).filter(
              (name) => present[name] === undefined,
          )
        : [];

    return { data, target, missingRequired, movedEntityIdToData };
}
