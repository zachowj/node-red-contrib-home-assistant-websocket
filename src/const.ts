export {
    ComparatorType,
    EntityStateCastType,
    NodeType,
    TypedInputTypes,
} from './helpers/migrate';
export const HA_EVENT_SERVICES_UPDATED = 'services_updated';
export const HA_EVENT_INTEGRATION = 'nodered';
export const HA_EVENT_COMPONENT_LOADED = 'component_loaded';
export const HA_EVENTS = 'ha_events';
export const HA_MIN_VERSION = '2026.4';
export const INTEGRATION_EVENT = 'integration';
export const INTEGRATION_LOADED = 'loaded';
export const INTEGRATION_NOT_LOADED = 'notloaded';
export const INTEGRATION_UNLOADED = 'unloaded';
export const NO_VERSION = '0.0.0';
// How long input waits for the companion integration to load after Home
// Assistant starts. Past this, input fails right away.
export const INTEGRATION_STARTUP_TIMEOUT_MS = 30_000;
/** The oldest version of the custom integration that the nodes work with */
export const COMPANION_MIN_VERSION = '5.1.0';
export const STATE_CONNECTING = 0;
export const STATE_CONNECTED = 1;
export const STATE_DISCONNECTED = 2;
export const STATE_ERROR = 3;
export const STATE_RUNNING = 4;
export const SERVER_ADD = '_ADD_';
export const PRINT_TO_DEBUG_TOPIC = 'home-assistant-print-to-debug';
export const TAGS_ALL = '__ALL_TAGS__';
export const TAGS_ENTITY_PREFIX = 'tag.';

export enum DeviceCapabilityType {
    Boolean = 'boolean',
    Duration = 'duration',
    Float = 'float',
    Integer = 'integer',
    Number = 'number',
    PositiveTimePeriod = 'positive_time_period_dict',
    Select = 'select',
    String = 'string',
    Text = 'text',
}

export enum EntityType {
    BinarySensor = 'binary_sensor',
    Button = 'button',
    Number = 'number',
    Select = 'select',
    Sensor = 'sensor',
    Switch = 'switch',
    Text = 'text',
    Time = 'time',
}

export enum ValueIntegrationMode {
    Get = 'get',
    Set = 'set',
    Listen = 'listen',
}

export enum TimeUnit {
    Milliseconds = 'milliseconds',
    Seconds = 'seconds',
    Minutes = 'minutes',
    Hours = 'hours',
    Days = 'days',
}
