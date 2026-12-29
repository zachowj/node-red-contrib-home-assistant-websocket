export enum ComparatorType {
    Is = 'is',
    IsNot = 'is_not',
    IsLessThan = 'lt',
    IsLessThanOrEqual = 'lte',
    IsGreaterThan = 'gt',
    IsGreaterThanOrEqual = 'gte',
    Includes = 'includes',
    DoesNotInclude = 'does_not_include',
    Contains = 'cont',
    DoesNotContain = 'does_not_cont',
    StartsWith = 'starts_with',
    InGroup = 'in_group',
    JSONata = 'jsonata',
    IsNull = 'is_null',
    IsNotNull = 'is_not_null',
    IsTrue = 'is_true',
    IsFalse = 'is_false',
    Regex = 'regex',
}

export type ComparatorGroup = 'ordered' | 'list' | 'jsonata' | 'other';

/**
 * The kind of value a comparator takes. Each node picks the types it offers
 * for each kind.
 */
export function comparatorGroup(comparator: string): ComparatorGroup {
    switch (comparator) {
        case ComparatorType.IsLessThan:
        case ComparatorType.IsLessThanOrEqual:
        case ComparatorType.IsGreaterThan:
        case ComparatorType.IsGreaterThanOrEqual:
            return 'ordered';
        case ComparatorType.Includes:
        case ComparatorType.DoesNotInclude:
            return 'list';
        case ComparatorType.JSONata:
            return 'jsonata';
        default:
            return 'other';
    }
}

export enum NodeType {
    Action = 'api-call-service',
    API = 'ha-api',
    CurrentState = 'api-current-state',
    Device = 'ha-device',
    Entity = 'ha-entity',
    EventsAll = 'server-events',
    EventsCalendar = 'ha-events-calendar',
    EventsState = 'server-state-changed',
    FireEvent = 'ha-fire-event',
    GetEntities = 'ha-get-entities',
    GetHistory = 'api-get-history',
    PollState = 'poll-state',
    RenderTemplate = 'api-render-template',
    Select = 'ha-select',
    Sentence = 'ha-sentence',
    TriggerState = 'trigger-state',
    Tag = 'ha-tag',
    Time = 'ha-time',
    WaitUntil = 'ha-wait-until',
    Webhook = 'ha-webhook',
    Zone = 'ha-zone',

    Server = 'server',
    DeviceConfig = 'ha-device-config',
    EntityConfig = 'ha-entity-config',

    BinarySensor = 'ha-binary-sensor',
    Button = 'ha-button',
    Number = 'ha-number',
    Sensor = 'ha-sensor',
    Switch = 'ha-switch',
    Text = 'ha-text',
    TimeEntity = 'ha-time-entity',
    UpdateConfig = 'ha-update-config',
}

export enum TypedInputTypes {
    Message = 'msg',
    Flow = 'flow',
    Global = 'global',
    Boolean = 'bool',
    JSON = 'json',
    Date = 'date',
    JSONata = 'jsonata',
    Number = 'num',
    String = 'str',
    None = 'none',
    Config = 'config',
    Data = 'data',
    Entity = 'entity',
    EntityState = 'entityState',
    EventData = 'eventData',
    Headers = 'headers',
    Params = 'params',
    TriggerId = 'triggerId',
    PrevEntity = 'prevEntity',
    Results = 'results',
    Regex = 're',
    Value = 'value',
    PreviousValue = 'previousValue',
    Attributes = 'attributes',
    TimeSinceChangedMs = 'timeSinceChangedMs',
    CalendarItem = 'calendarItem',
    DeviceId = 'deviceId',
    TimedOut = 'timedOut',
    Enviroment = 'env',
}

// Order matters - used in dropdowns
export enum EntityStateCastType {
    String = 'string',
    Number = 'number',
    Boolean = 'boolean',
    HA_Boolean = 'ha_boolean',
}
