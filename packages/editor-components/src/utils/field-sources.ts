import type { NRSelectItem } from '../components/NRSelect/NRSelect.js';
import type { TypedInputType } from '../components/NRTypedInput/NRTypedInput.js';
import { FA_ICONS } from './fa-icons.js';
import {
    DYNAMIC_SOURCES,
    type FieldSource,
    FIXED_VALUE,
    JSONATA,
} from './field-schema.js';
import { t } from './translate.js';

/*
 * The controls that say where a field's value comes from: a button beside the
 * widget of a fixed value, and a typed input for the other sources.
 */

// env and jsonata are named like the typed input's types
const SOURCE_LABELS: Record<FieldSource, string> = {
    [FIXED_VALUE]: 'fieldForm.source.value',
    msg: 'fieldForm.source.msg',
    flow: 'fieldForm.source.flow',
    global: 'fieldForm.source.global',
    env: 'common.env',
    [JSONATA]: 'common.jsonata',
};

/** The options of the button beside a fixed value's widget. */
export function sourceItems(): NRSelectItem[] {
    return [
        {
            value: FIXED_VALUE,
            label: t(SOURCE_LABELS[FIXED_VALUE]),
            icon: FA_ICONS.exchange,
        },
        ...DYNAMIC_SOURCES.map((source) => ({
            value: source,
            label: t(SOURCE_LABELS[source]),
        })),
    ];
}

/** The typed input's types; `fixed` adds the way back to a fixed value. */
export function sourceTypes(fixed = true): (string | TypedInputType)[] {
    const back = {
        value: FIXED_VALUE,
        label: t(SOURCE_LABELS[FIXED_VALUE]),
        hasValue: false,
    };
    return [...(fixed ? [back] : []), 'msg', 'flow', 'global', 'env', JSONATA];
}
