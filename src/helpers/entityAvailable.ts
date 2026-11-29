import {
    COMPANION_MIN_VERSION_INPUT_ENTITY,
    COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
    TypedInputTypes,
} from '../const';
import { companionVersionAtLeast } from './companionVersion';

/** Default Available config (migration / new nodes): always send available true with state. */
export function isDefaultAvailableConfig(
    available: string,
    availableType: string,
): boolean {
    return availableType === TypedInputTypes.Boolean && available === 'true';
}

export function companionSupportsSensorEntityAvailable(
    version: string,
): boolean {
    return companionVersionAtLeast(
        version,
        COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
    );
}

export function companionSupportsInputEntity(version: string): boolean {
    return companionVersionAtLeast(version, COMPANION_MIN_VERSION_INPUT_ENTITY);
}
