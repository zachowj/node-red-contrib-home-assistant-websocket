import {
    EntityType,
    NodeType,
    TypedInputTypes,
    ValueIntegrationMode,
} from '../const';
import { element } from './element';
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
    const mode = element<HTMLSelectElement>('node-input-mode');
    const update = () => {
        const isSet = mode.value === ValueIntegrationMode.Set;
        for (const row of document.querySelectorAll<HTMLElement>(
            '.ha-sensor-set-only',
        )) {
            row.style.display = isSet ? '' : 'none';
        }
        element<HTMLInputElement>('node-input-inputs').value =
            mode.value === ValueIntegrationMode.Listen ? '0' : '1';
        setOutputTypes(
            outputsId,
            isSet
                ? ['sentData']
                : [
                      TypedInputTypes.Value,
                      TypedInputTypes.PreviousValue,
                      TypedInputTypes.Attributes,
                  ],
        );
    };
    mode.addEventListener('change', update);
    update();
}
