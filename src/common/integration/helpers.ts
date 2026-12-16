import { HassExposedConfig } from '../../editor/types';

// Home Assistant's limits for a number entity that has none set
export const DEFAULT_MIN_VALUE = 0;
export const DEFAULT_MAX_VALUE = 100;

export function createHaConfig(config: HassExposedConfig[]) {
    return config.reduce(
        (acc, c) => {
            if (c.value === '') return acc;
            return { ...acc, [c.property]: c.value };
        },
        {} as Record<string, any>,
    );
}

/** The settings without undefined and empty values, which an update ignores */
export function removeEmptySettings(
    config: Record<string, any>,
): Record<string, any> {
    return Object.fromEntries(
        Object.entries(config).filter(
            ([, value]) => value !== undefined && value?.length !== 0,
        ),
    );
}
