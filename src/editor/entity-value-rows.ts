import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { NRSelectField } from '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import {
    COMPANION_MIN_VERSION_INPUT_ENTITY,
    TypedInputTypes,
    ValueIntegrationMode,
} from '../const';
import { element } from './element';
import * as exposeNode from './exposenode';
import { onFieldChange, showRowsWhen } from './node-red/fields';

function setRow(
    rowId: string,
    inputId: string,
    label: string,
    types: TypedInputTypes[],
): void {
    element<NRCompoundField>(rowId).label = label;
    const input = element<NRTypedInput>(inputId);
    input.types = types;
    input.label = label;
}

/**
 * The value and available rows of the nodes whose entity value Home Assistant
 * and the flow can both set (number, select, text, time), for `oneditprepare`.
 * The rows show only in set mode. `literalType` is the type of a value typed
 * into the node.
 */
export function setupEntityValueRows({
    valueLabel,
    availableLabel,
    literalType,
}: {
    valueLabel: string;
    availableLabel: string;
    literalType: TypedInputTypes.Number | TypedInputTypes.String;
}): void {
    showRowsWhen(
        '#value-row, #available-row',
        '#node-input-mode',
        (mode) => mode === ValueIntegrationMode.Set,
    );
    onFieldChange<NRSelectField>('#node-input-mode', (mode) => {
        element<HTMLInputElement>('node-input-inputs').value =
            mode.value === ValueIntegrationMode.Listen ? '0' : '1';
    });

    setRow('value-row', 'node-input-value', valueLabel, [
        TypedInputTypes.Message,
        TypedInputTypes.Flow,
        TypedInputTypes.Global,
        TypedInputTypes.JSONata,
        literalType,
    ]);
    setRow('available-row', 'node-input-available', availableLabel, [
        TypedInputTypes.Message,
        TypedInputTypes.Flow,
        TypedInputTypes.Global,
        TypedInputTypes.Boolean,
        TypedInputTypes.JSONata,
    ]);
    exposeNode.setupAvailableCompanionWarning(
        COMPANION_MIN_VERSION_INPUT_ENTITY,
    );
}
