import InputError from '../../common/errors/InputError';
import TypedInputService from '../../common/services/TypedInputService';
import { DeviceCapabilityType, TimeUnit, TypedInputTypes } from '../../const';
import { HassDeviceCapability } from '../../types/home-assistant';
import { NodeMessage } from '../../types/nodes';
import { FIXED_VALUE } from '../action/shared';

interface Kind {
    /** `undefined` when the value read is not of this kind. */
    cast: (value: unknown) => unknown;
    error: string;
}

const number: Kind = {
    cast: (value) => {
        if (typeof value !== 'number' && typeof value !== 'string') return;
        if (typeof value === 'string' && !value.trim()) return;
        const cast = Number(value);
        return Number.isFinite(cast) ? cast : undefined;
    },
    error: 'ha-device.error.field_not_number',
};

const text: Kind = {
    cast: (value) =>
        ['boolean', 'number', 'string'].includes(typeof value)
            ? String(value)
            : undefined,
    error: 'ha-device.error.field_not_text',
};

/** The kinds that can be read; a value for any other is sent as it is. */
const KINDS: Partial<Record<DeviceCapabilityType, Kind>> = {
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
