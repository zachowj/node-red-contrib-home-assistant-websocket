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

const customTypes = {
    attributes: {
        value: 'attributes',
        label: i18n('home-assistant.label.output_value.attributes'),
        hasValue: false,
    },
    config: { value: 'config', label: 'config.', hasValue: true },
    deviceId: {
        value: 'deviceId',
        label: i18n('home-assistant.label.output_value.device_id'),
        hasValue: false,
    },
    entity: {
        value: 'entity',
        label: i18n('home-assistant.label.output_value.entity'),
        hasValue: false,
    },
    entityId: {
        value: 'triggerId',
        label: i18n('home-assistant.label.output_value.entity_id'),
        hasValue: false,
    },
    entityState: {
        value: 'entityState',
        label: i18n('home-assistant.label.output_value.entity_state'),
        hasValue: false,
        options: entityStateOptions,
    },
    eventData: {
        value: 'eventData',
        label: i18n('home-assistant.label.output_value.event_data'),
        hasValue: false,
    },
    headers: {
        value: 'headers',
        label: i18n('home-assistant.label.output_value.headers'),
        hasValue: false,
    },
    params: {
        value: 'params',
        label: i18n('home-assistant.label.output_value.params'),
        hasValue: false,
    },
    prevEntity: {
        value: 'prevEntity',
        label: i18n('home-assistant.label.output_value.previous_entity'),
        hasValue: false,
    },
    previousValue: {
        value: 'previousValue',
        label: i18n('home-assistant.label.output_value.previous_value'),
        hasValue: false,
    },
    results: {
        value: 'results',
        label: i18n('home-assistant.label.output_value.results'),
        hasValue: false,
    },
    receivedData: {
        value: 'data',
        label: i18n('home-assistant.label.output_value.received_data'),
        hasValue: false,
    },
    sentData: {
        value: 'data',
        label: i18n('home-assistant.label.output_value.sent_data'),
        hasValue: false,
    },
    tagId: {
        value: 'triggerId',
        label: i18n('home-assistant.label.output_value.tag_id'),
        hasValue: false,
    },
    timedOut: {
        value: 'timedOut',
        label: i18n('home-assistant.label.output_value.timed_out'),
        hasValue: false,
    },
    timeSinceChangedMs: {
        value: 'timeSinceChangedMs',
        label: i18n('home-assistant.label.output_value.time_since_changed_ms'),
        hasValue: false,
    },
    triggerId: {
        value: 'triggerId',
        label: i18n('home-assistant.label.output_value.trigger_id'),
        hasValue: false,
    },
    value: {
        value: 'value',
        label: i18n('home-assistant.label.output_value.value'),
        hasValue: false,
    },
    calendarItem: {
        value: 'calendarItem',
        label: i18n('home-assistant.label.output_value.calendar_item'),
        hasValue: false,
    },
} satisfies Record<string, EditorWidgetTypedInputTypeDefinition>;

/** A value type a node can name as its own. */
export type OutputTypeName = keyof typeof customTypes | 'msg';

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
    extraTypes: OutputTypeName[] = [],
): HATypedInputTypeOptions {
    const valueTypes: HATypedInputTypeOptions = [
        ...extraTypes.flatMap((type) =>
            type === 'msg' ? [] : [customTypes[type]],
        ),
        ...defaultTypes,
    ];
    if (extraTypes.includes('msg')) {
        const index = valueTypes.indexOf(TypedInputTypes.Flow);
        valueTypes.splice(index, 0, TypedInputTypes.Message);
    }

    return valueTypes;
}
