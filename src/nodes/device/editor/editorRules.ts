import { TypedInputTypes } from '../../../const';
import type { ControlProperties } from '../../../editor/node-red/fields';
import {
    type OutputTypeName,
    outputValueTypes,
} from '../../../editor/output-value-types';
import type { OutputProperty } from '../../../editor/types';
import { DeviceType } from '../const';

const EXTRA_TYPES: Record<DeviceType, OutputTypeName[]> = {
    [DeviceType.Action]: ['sentData'],
    [DeviceType.Trigger]: ['eventData', 'triggerId'],
};

/** The output rows a node of that type starts with. */
export const defaultRows = (type: DeviceType): OutputProperty[] =>
    type === DeviceType.Trigger
        ? [
              {
                  property: 'payload',
                  propertyType: TypedInputTypes.Message,
                  value: '',
                  valueType: 'eventData',
              },
              {
                  property: 'topic',
                  propertyType: TypedInputTypes.Message,
                  value: '',
                  valueType: 'triggerId',
              },
          ]
        : [];

/** What follows the node's type. */
export function deviceTypeRule({
    deviceType,
}: {
    deviceType: DeviceType;
}): ControlProperties {
    return {
        'device-form': { type: deviceType },
        'node-input-outputProperties': {
            valueTypes: outputValueTypes(EXTRA_TYPES[deviceType]),
            // rows still at the old type's defaults take the new one's
            defaults: defaultRows(deviceType),
        },
    };
}
