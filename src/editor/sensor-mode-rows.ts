import type { NRSelectField } from '@ha-websocket/editor-components/components/FormRow/NRSelectField';

import {
    EntityType,
    NodeType,
    TypedInputTypes,
    ValueIntegrationMode,
} from '../const';
import { element } from './element';
import { onFieldChange, showRowsWhen } from './node-red/fields';
import { setOutputTypes } from './output-properties-row';

/** The `defaults` of the mode settings of a sensor or binary sensor node */
export const sensorModeDefaults = {
    inputs: { value: 1 },
    outputs: { value: 1 },
    mode: { value: ValueIntegrationMode.Set },
    exposeAsEntityConfig: {
        value: '',
        type: NodeType.EntityConfig,
        filter: (config: { entityType: EntityType }) =>
            config.entityType === EntityType.Switch,
        required: false,
    },
};

/**
 * The mode select of a sensor or binary sensor node, for `oneditprepare`, after
 * the output properties are filled. Elements with `ha-sensor-set-only` show
 * only in set mode, and each mode offers its own output values. Listen has no
 * input. `exposenode` shows the expose-as row.
 */
export function setupSensorModeRows(outputsId: string): void {
    // A node saved at the current version can be without a mode, so no
    // migration fills it in; Done saves what is selected here
    const select = element<NRSelectField>('node-input-mode');
    if (!select.value) select.value = ValueIntegrationMode.Set;
    showRowsWhen(
        '.ha-sensor-set-only',
        '#node-input-mode',
        (mode) => mode === ValueIntegrationMode.Set,
    );
    onFieldChange<NRSelectField>(
        '#node-input-mode',
        (mode) => {
            element<HTMLInputElement>('node-input-inputs').value =
                mode.value === ValueIntegrationMode.Listen ? '0' : '1';
            setOutputTypes(
                outputsId,
                mode.value === ValueIntegrationMode.Set
                    ? ['sentData']
                    : [
                          TypedInputTypes.Value,
                          TypedInputTypes.PreviousValue,
                          TypedInputTypes.Attributes,
                      ],
            );
        },
        { immediate: true },
    );
}
