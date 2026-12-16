import { isDeepStrictEqual } from 'util';

import { HassExposedConfig } from '../../editor/types';
import { RuntimeConfig } from '../services/StorageService/types';

// Home Assistant's settings for a number entity that has none set
export const DEFAULT_MIN_VALUE = 0;
export const DEFAULT_MAX_VALUE = 100;
export const DEFAULT_NUMBER_CONFIG: Record<string, any> = {
    min_value: DEFAULT_MIN_VALUE,
    max_value: DEFAULT_MAX_VALUE,
    step_value: 1,
    mode: 'auto',
};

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

/** The settings changed at runtime, without the editor's values */
export function getRuntimeValues(
    runtimeConfig: RuntimeConfig = {},
): Record<string, any> {
    return Object.fromEntries(
        Object.entries(runtimeConfig).map(([key, { value }]) => [key, value]),
    );
}

/**
 * The runtime changes to keep after a deploy: the latest change to a setting
 * wins, so one that was edited in the editor since is dropped.
 */
export function keepRuntimeConfig(
    runtimeConfig: RuntimeConfig,
    haConfig: HassExposedConfig[],
): RuntimeConfig {
    const editorConfig = createHaConfig(haConfig);
    const kept = Object.fromEntries(
        Object.entries(runtimeConfig).filter(([key, { editorValue }]) =>
            isDeepStrictEqual(editorValue, editorConfig[key]),
        ),
    );

    // A kept limit can cross the other one when that was edited
    const { min_value: min, max_value: max }: Record<string, any> = {
        ...editorConfig,
        ...getRuntimeValues(kept),
    };
    if (Number(min ?? DEFAULT_MIN_VALUE) >= Number(max ?? DEFAULT_MAX_VALUE)) {
        delete kept.min_value;
        delete kept.max_value;
    }
    return kept;
}
