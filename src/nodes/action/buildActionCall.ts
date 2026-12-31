import InputError from '../../common/errors/InputError';
import { ACTION_QUIRKS } from './quirks';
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
    // TODO: Remove in version 2.0
    movedEntityIdToData: boolean;
}

/**
 * The keys Home Assistant splits a `media` object into. The editor's copy is in
 * the components package, which server code can't take values from.
 */
const MEDIA_KEYS = ['media_content_id', 'media_content_type'];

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

/**
 * Home Assistant takes media as one `media` object or as its two keys, and
 * rejects a call holding both. So a later layer using one form overrides the
 * earlier layers in the other.
 */
function mergeMedia(data: Data, layer: Data): Data {
    const merged = { ...data };
    const hasKeys = MEDIA_KEYS.some((key) => key in layer);
    if ('media' in layer) {
        if (!hasKeys) MEDIA_KEYS.forEach((key) => delete merged[key]);
    } else if (hasKeys && isPlainObject(merged.media)) {
        for (const key of MEDIA_KEYS) {
            if (key in merged.media) merged[key] = merged.media[key];
        }
        delete merged.media;
    }
    return { ...merged, ...layer };
}

/**
 * The form's fields as the action takes them: the one item of a list where it
 * wants a single value. Data and the message are left as written.
 */
function formFields(fields: Data | undefined, action: string): Data {
    const result = { ...fields };
    for (const name of ACTION_QUIRKS[action]?.singleValue ?? []) {
        const value = result[name];
        if (Array.isArray(value) && value.length === 1) result[name] = value[0];
    }
    return result;
}

/** `action` is `domain.service`, for what is particular to it. */
export function buildActionCall(
    sources: ActionCallSources,
    service?: ServiceDefinition,
    action = '',
): ActionCall {
    const takesMedia = service?.fields?.media?.selector?.media !== undefined;
    const layers: Data[] = [
        formFields(sources.fields, action),
        requireObject(sources.data, 'data'),
        objectOrEmpty(sources.globalContext),
        objectOrEmpty(sources.flowContext),
        requireObject(sources.payloadData, 'msg.payload.data'),
    ];
    const data = layers.reduce(
        (merged, layer) =>
            takesMedia ? mergeMedia(merged, layer) : { ...merged, ...layer },
        {},
    );

    // A target type set in the message replaces the configured one. Lists are
    // not combined, and undefined leaves the configured one in place
    const target: Data = { ...sources.configTarget };
    for (const [key, value] of Object.entries(sources.payloadTarget ?? {})) {
        if (value !== undefined) target[key] = value;
    }
    for (const key of Object.keys(target)) {
        if (target[key] === undefined) delete target[key];
    }

    // TODO: Remove in version 2.0
    // As 0.x did: entity_id belongs in the data of an action that takes it as a
    // field, so a single one set as a target is sent there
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
              (name) =>
                  present[name] === undefined &&
                  !(
                      name === 'media' &&
                      takesMedia &&
                      present.media_content_id !== undefined
                  ),
          )
        : [];

    return { data, target, missingRequired, movedEntityIdToData };
}
