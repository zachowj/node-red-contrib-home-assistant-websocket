import { TypedInputTypes, ValueIntegrationMode } from '../const';
import { outputValueTypes } from './output-value-types';
import { inputCount } from './valueEntitySave';

/**
 * The inputs field follows the mode before Done too: the Appearance tab's input
 * labels read it.
 */
export const inputsRule = ({ mode }: { mode: string }) => ({
    inputs: { value: String(inputCount(mode)) },
});

/**
 * A sensor or binary sensor outputs what was sent to it in set mode, and the
 * entity's value otherwise.
 */
export const sensorEditorRules =
    (outputsId: string) =>
    ({ mode }: { mode: string }) => ({
        ...inputsRule({ mode }),
        [outputsId]: {
            valueTypes: outputValueTypes(
                mode === ValueIntegrationMode.Set
                    ? ['sentData']
                    : [
                          TypedInputTypes.Value,
                          TypedInputTypes.PreviousValue,
                          TypedInputTypes.Attributes,
                      ],
            ),
        },
    });
