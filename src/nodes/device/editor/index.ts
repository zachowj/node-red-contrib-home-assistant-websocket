import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaDeviceForm/HaDeviceForm';

import type { HaDeviceForm } from '@ha-websocket/editor-components/components/HaDeviceForm/HaDeviceForm';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef } from 'node-red';

import { EntityType, NodeType } from '../../../const';
import { prependToTray } from '../../../editor/alert';
import { element } from '../../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../../editor/ha';
import { i18n } from '../../../editor/i18n';
import { followFields } from '../../../editor/node-red/fields';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../../editor/output-properties-row';
import { HassNodeProperties, OutputProperty } from '../../../editor/types';
import {
    HassDeviceAction,
    HassDeviceTrigger,
} from '../../../types/home-assistant';
import { DeviceType } from '../const';
import { defaultRows, deviceTypeRule } from './editorRules';
import { inputCount } from './editorSave';

type DeviceEvent = HassDeviceTrigger | HassDeviceAction;

function validateCapabilities(capabilities: any) {
    if (!Array.isArray(capabilities)) return true;

    for (const capability of capabilities) {
        // a source names what to read, which the node checks when it sends
        if ((capability.valueType ?? 'value') !== 'value') continue;

        switch (capability.type) {
            case 'float':
            case 'number':
                if (!Number.isFinite(Number(capability.value))) {
                    return false;
                }
                break;
            case 'positive_time_period_dict': {
                const sign = Math.sign(capability.value);
                if (sign === -1) return false;
                break;
            }
            case 'duration': {
                if (!capability.value || typeof capability.value !== 'object') {
                    return false;
                }
                const invalid = Object.values(capability.value).some(
                    (v) =>
                        typeof v !== 'number' || !Number.isFinite(v) || v < 0,
                );
                if (invalid) return false;
                break;
            }
        }
    }

    return true;
}

interface DeviceEditorNodeProperties extends HassNodeProperties {
    deviceType: string;
    device: string;
    event?: string | DeviceEvent;
    capabilities?: any[];
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;

    // deprecated but still needed for migration
    exposeToHomeAssistant: undefined;
    haConfig: undefined;
}

const DeviceEditor: EditorNodeDef<DeviceEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.Beta,
    inputs: 0,
    outputs: 1,
    icon: 'font-awesome/fa-cube',
    paletteLabel: () => i18n('ha-device.node.name'),
    label: function () {
        return (
            this.name ||
            i18n(
                this.deviceType === DeviceType.Action
                    ? 'ha-device.node.default_name_action'
                    : 'ha-device.node.default_name_trigger',
            )
        );
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.Device) },
        exposeAsEntityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Switch,
            required: false,
        },
        // @ts-ignore - DefinitelyTyped sets property to unchangable
        inputs: { value: 0 },
        deviceType: { value: DeviceType.Trigger },
        device: { value: '' },
        event: { value: undefined, validate: (v) => v !== undefined },
        capabilities: { value: [], validate: validateCapabilities },
        outputProperties: {
            value: defaultRows(DeviceType.Trigger),
            validate: validateOutputProperties,
        },

        // deprecated but still needed for migration
        exposeToHomeAssistant: { value: undefined },
        haConfig: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);
        prependToTray(ha.betaWarning(1467));
        element<HaDeviceForm>('device-form').value = {
            device: this.device,
            event: this.event,
            capabilities: this.capabilities,
        };
        setOutputProperties('device-outputs', this.outputProperties);
        followFields<{ deviceType: DeviceType }>(
            ['deviceType'],
            deviceTypeRule,
        );
    },
    oneditsave: function () {
        // @ts-ignore - DefinitelyTyped is wrong
        this.inputs = inputCount(
            element<HTMLSelectElement>('node-input-deviceType').value,
        );

        // Nothing until it has all loaded, so that clicking Done before that
        // (or after a failure) loses nothing
        const loaded = element<HaDeviceForm>('device-form').value;
        if (loaded) {
            this.device = loaded.device;
            this.event = loaded.event as unknown as DeviceEvent;
            this.capabilities = loaded.capabilities;
        }
        this.outputProperties = getOutputProperties('device-outputs');
    },
};

export default DeviceEditor;
