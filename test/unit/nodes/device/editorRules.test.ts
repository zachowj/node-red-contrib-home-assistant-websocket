import { describe, expect, it, vi } from 'vitest';

import { DeviceType } from '../../../../src/nodes/device/const';
import {
    defaultRows,
    deviceTypeRule,
} from '../../../../src/nodes/device/editor/editorRules';
import { inputCount } from '../../../../src/nodes/device/editor/editorSave';

// the value type labels are translated as the module loads
vi.hoisted(() => vi.stubGlobal('RED', { _: (id: string) => id }));

const valueTypes = (deviceType: DeviceType) =>
    (
        deviceTypeRule({ deviceType })['node-input-outputProperties']
            .valueTypes as (string | { value: string })[]
    ).map((type) => (typeof type === 'string' ? type : type.value));

describe('device editor rules', () => {
    it('gives the form the type', () => {
        expect(
            deviceTypeRule({ deviceType: DeviceType.Action })['device-form'],
        ).toEqual({ type: 'action' });
    });

    it('offers the value types of the type', () => {
        expect(valueTypes(DeviceType.Trigger)).toEqual(
            expect.arrayContaining(['eventData', 'triggerId']),
        );
        expect(valueTypes(DeviceType.Trigger)).not.toContain('data');
        expect(valueTypes(DeviceType.Action)).toContain('data');
        expect(valueTypes(DeviceType.Action)).not.toContain('eventData');
    });

    it('starts a trigger with two rows and an action with none', () => {
        expect(
            defaultRows(DeviceType.Trigger).map((row) => row.valueType),
        ).toEqual(['eventData', 'triggerId']);
        expect(defaultRows(DeviceType.Action)).toEqual([]);
        expect(
            deviceTypeRule({ deviceType: DeviceType.Trigger })[
                'node-input-outputProperties'
            ].defaults,
        ).toEqual(defaultRows(DeviceType.Trigger));
    });

    it('gives only an action an input', () => {
        expect(inputCount(DeviceType.Action)).toBe(1);
        expect(inputCount(DeviceType.Trigger)).toBe(0);
    });
});
