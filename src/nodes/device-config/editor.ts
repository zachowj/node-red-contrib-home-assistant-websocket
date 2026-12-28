import '@ha-websocket/editor-components/components/FormRow/NRTextField';

import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { NodeType } from '../../const';
import ha, { NodeCategory } from '../../editor/ha';
import { i18n } from '../../editor/i18n';

export interface DeviceConfigEditorNodeProperties extends EditorNodeProperties {
    version: number;
    hwVersion: string;
    manufacturer: string;
    model: string;
    swVersion: string;
}

const DeviceConfigEditor: EditorNodeDef<DeviceConfigEditorNodeProperties> = {
    category: NodeCategory.Config,
    defaults: {
        version: { value: getCurrentVersion(NodeType.DeviceConfig) },
        name: { value: '', required: false },
        hwVersion: { value: '', required: false },
        manufacturer: { value: 'Node-RED', required: false },
        model: { value: '', required: false },
        swVersion: { value: '', required: false },
    },
    icon: 'font-awesome/fa-device',
    label: function (): string {
        return this.name || i18n('ha-device-config.node.name');
    },
    oneditprepare: function () {
        ha.setup(this);
    },
};

export default DeviceConfigEditor;
