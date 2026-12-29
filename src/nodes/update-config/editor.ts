import '@ha-websocket/editor-components/components/FormRow/NRTextField';

import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef } from 'node-red';

import { NodeType } from '../../const';
import { restoreAddEntityConfig } from '../../editor/entityType';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import { HassNodeProperties, OutputProperty } from '../../editor/types';

interface UpdateConfigEditorNodeProperties extends HassNodeProperties {
    entityConfig: any;
    outputProperties: OutputProperty[];
}

const UpdateConfigEditor: EditorNodeDef<UpdateConfigEditorNodeProperties> = {
    category: NodeCategory.HomeAssistantEntities,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    icon: 'font-awesome/fa-asterisk',
    align: 'right',
    paletteLabel: () => i18n('ha-update-config.node.name'),
    label: function () {
        return this.name || i18n('ha-update-config.node.name');
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        entityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            required: false,
        },
        version: { value: getCurrentVersion(NodeType.UpdateConfig) },
        outputProperties: {
            value: [],
            validate: validateOutputProperties,
        },
    },
    oneditprepare: function () {
        ha.setup(this);

        restoreAddEntityConfig(this.entityConfig);

        setOutputProperties('update-config-outputs', this.outputProperties);
    },
    oneditsave: function () {
        this.outputProperties = getOutputProperties('update-config-outputs');
    },
};

export default UpdateConfigEditor;
