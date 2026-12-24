import { EditorWidgetTypedInputTypeDefinition } from 'node-red';

import { EntityStateCastType, TypedInputTypes } from '../const';
import { i18n } from './i18n';
import { HATypedInputTypeOptions } from './types';

const entityStateOptions = Object.values(EntityStateCastType).map((type) => ({
    value: type,
    label: i18n(
        `home-assistant.label.entity_state_cast.option.${type.toLowerCase()}`,
    ),
}));

const customTypes: { [key: string]: EditorWidgetTypedInputTypeDefinition } = {
    attributes: { value: 'attributes', label: 'attributes', hasValue: false },
    config: { value: 'config', label: 'config.', hasValue: true },
    deviceId: { value: 'deviceId', label: 'device id', hasValue: false },
    entity: { value: 'entity', label: 'entity', hasValue: false },
    entityId: { value: 'triggerId', label: 'entity id', hasValue: false },
    entityState: {
        value: 'entityState',
        label: 'entity state',
        hasValue: false,
        options: entityStateOptions,
    },
    eventData: { value: 'eventData', label: 'event data', hasValue: false },
    headers: { value: 'headers', label: 'headers', hasValue: false },
    params: { value: 'params', label: 'params', hasValue: false },
    prevEntity: {
        value: 'prevEntity',
        label: 'previous entity',
        hasValue: false,
    },
    previousValue: {
        value: 'previousValue',
        label: 'previous value',
        hasValue: false,
    },
    results: { value: 'results', label: 'results', hasValue: false },
    receivedData: { value: 'data', label: 'received data', hasValue: false },
    sentData: { value: 'data', label: 'sent data', hasValue: false },
    tagId: { value: 'triggerId', label: 'tag id', hasValue: false },
    timedOut: { value: 'timedOut', label: 'timed out', hasValue: false },
    timeSinceChangedMs: {
        value: 'timeSinceChangedMs',
        label: 'time since changed (ms)',
        hasValue: false,
    },
    triggerId: { value: 'triggerId', label: 'trigger id', hasValue: false },
    value: { value: 'value', label: 'value', hasValue: false },
    calendarItem: {
        value: 'calendarItem',
        label: 'calendar item',
        hasValue: false,
    },
};
const defaultTypes: HATypedInputTypeOptions = [
    customTypes.config,
    TypedInputTypes.Flow,
    TypedInputTypes.Global,
    TypedInputTypes.String,
    TypedInputTypes.Number,
    TypedInputTypes.Boolean,
    TypedInputTypes.Date,
    TypedInputTypes.JSONata,
];

/**
 * What an output property can be set to: the node's own types, named in
 * `extraTypes`, then the ones every node offers.
 */
export function outputValueTypes(
    extraTypes: string[] = [],
): HATypedInputTypeOptions {
    let valueTypes = extraTypes.reduce((acc, type) => {
        if (type in customTypes) return [...acc, customTypes[type]];

        return acc;
    }, [] as HATypedInputTypeOptions);

    valueTypes = [...valueTypes, ...defaultTypes];
    if (extraTypes.includes(TypedInputTypes.Message)) {
        const index = valueTypes.indexOf(TypedInputTypes.Flow);
        valueTypes.splice(index, 0, TypedInputTypes.Message);
    }

    return valueTypes;
}
