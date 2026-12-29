import InputError from '../../common/errors/InputError';
import TypedInputService from '../../common/services/TypedInputService';
import { DeviceCapabilityType, TimeUnit, TypedInputTypes } from '../../const';
import { parseAvailableValue } from '../../helpers/utils';
import { HassDeviceCapability } from '../../types/home-assistant';
import { NodeMessage } from '../../types/nodes';
import { FIXED_VALUE } from '../action/shared';

interface Kind {
    /** `undefined` when the value read is not of this kind. */
    cast: (value: unknown) => unknown;
    error: string;
}

const number = {
    cast: (value: unknown) => {
        if (typeof value !== 'number' && typeof value !== 'string') return;
        if (typeof value === 'string' && !value.trim()) return;
        const cast = Number(value);
        return Number.isFinite(cast) ? cast : undefined;
    },
    error: 'ha-device.error.field_not_number',
} satisfies Kind;

const text: Kind = {
    cast: (value) =>
        ['boolean', 'number', 'string'].includes(typeof value)
            ? String(value)
            : undefined,
    error: 'ha-device.error.field_not_text',
};

const boolean: Kind = {
    cast: parseAvailableValue,
    error: 'ha-device.error.field_not_boolean',
};

const isOption = (value: unknown) =>
    (typeof value === 'string' && value !== '') ||
    typeof value === 'number' ||
    typeof value === 'boolean';

// whether the field takes one or several is Home Assistant's to check
const select: Kind = {
    cast: (value) => {
        if (Array.isArray(value)) {
            return value.every(isOption) ? value.map(String) : undefined;
        }
        return isOption(value) ? String(value) : undefined;
    },
    error: 'ha-device.error.field_not_option',
};

const DURATION_UNITS = ['days', 'hours', 'minutes', 'seconds', 'milliseconds'];

/** A dictionary of time units, or a number of seconds. */
const duration: Kind = {
    cast: (value) => {
        const parts =
            value && typeof value === 'object' ? value : { seconds: value };
        const entries = Object.entries(parts).map(
            ([unit, amount]) => [unit, number.cast(amount)] as const,
        );
        const valid = entries.every(
            ([unit, amount]) =>
                DURATION_UNITS.includes(unit) &&
                typeof amount === 'number' &&
                amount >= 0,
        );
        return entries.length && valid
            ? Object.fromEntries(entries)
            : undefined;
    },
    error: 'ha-device.error.field_not_duration',
};

/** How to read each kind; a value of any other is sent as it is. */
const KINDS: Partial<Record<DeviceCapabilityType, Kind>> = {
    [DeviceCapabilityType.Boolean]: boolean,
    [DeviceCapabilityType.Duration]: duration,
    [DeviceCapabilityType.PositiveTimePeriod]: duration,
    [DeviceCapabilityType.Select]: select,
    [DeviceCapabilityType.Float]: number,
    [DeviceCapabilityType.Integer]: number,
    [DeviceCapabilityType.Number]: number,
    [DeviceCapabilityType.String]: text,
    [DeviceCapabilityType.Text]: text,
};

/** A stored value as Home Assistant takes it. */
export function fixedValue({ type, value, unit }: HassDeviceCapability) {
    // the form stores a period as an amount and its unit
    return type === DeviceCapabilityType.PositiveTimePeriod
        ? { [unit || TimeUnit.Seconds]: value }
        : value;
}

async function resolveCapability(
    capability: HassDeviceCapability,
    typedInputService: TypedInputService,
    message: NodeMessage,
) {
    const { name, type, value, valueType } = capability;
    if (!valueType || valueType === FIXED_VALUE) return fixedValue(capability);

    let read: unknown;
    try {
        read = await typedInputService.getValue(
            String(value ?? ''),
            valueType as TypedInputTypes,
            { message },
        );
    } catch (e) {
        throw new InputError([
            'ha-device.error.field_read_failed',
            { field: name, error: e instanceof Error ? e.message : String(e) },
        ]);
    }

    // Node-RED reads an environment variable that isn't set as ''
    const unset = valueType === TypedInputTypes.Enviroment && read === '';
    if (read === undefined || read === null || unset) {
        throw new InputError([
            'ha-device.error.field_no_value',
            { field: name, source: valueType, value: String(value) },
        ]);
    }

    const kind = KINDS[type];
    if (!kind) return read;

    const cast = kind.cast(read);
    if (cast === undefined) {
        throw new InputError([
            kind.error,
            { field: name, value: JSON.stringify(read) },
        ]);
    }
    return cast;
}

/**
 * The capabilities as `{name: value}`, each one that names a source read with
 * the incoming message.
 */
export async function resolveCapabilities(
    capabilities: HassDeviceCapability[],
    typedInputService: TypedInputService,
    message: NodeMessage,
) {
    const resolved: Record<string, unknown> = {};
    for (const capability of capabilities) {
        resolved[capability.name] = await resolveCapability(
            capability,
            typedInputService,
            message,
        );
    }
    return resolved;
}
