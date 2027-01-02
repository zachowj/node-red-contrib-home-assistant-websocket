/** The value types that read their value from somewhere else. */
const LOOKUP_TYPES = ['jsonata', 'msg', 'flow', 'global', 'entity'] as const;

/**
 * What the editor offers a registry condition. Its values compare as text, so
 * it has no number or boolean.
 */
export const registryValueTypes = ['str', ...LOOKUP_TYPES] as const;

/**
 * What get entities' editor offers its other conditions, and what
 * `msg.payload.conditions` accepts on any condition. The format is public, so
 * a value can be added here but not removed.
 */
export const conditionValueTypes = [
    'str',
    'num',
    'bool',
    ...LOOKUP_TYPES,
] as const;
