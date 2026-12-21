import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef } from 'node-red';

import { NodeType } from '../../const';
import * as haOutputs from '../../editor/components/output-properties';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import {
    getOutputProperties,
    setOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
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
    paletteLabel: 'update config',
    label: function () {
        return this.name || 'update config';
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
            validate: haOutputs.validate,
        },
    },
    oneditprepare: function () {
        ha.setup(this);
        haServer.init(this, '#node-input-server');

        if (this.entityConfig === '_ADD_') {
            $('#node-input-entityConfig').val('_ADD_');
        }

        setOutputProperties('update-config-outputs', this.outputProperties);

        insertSocialBar('update-config');
    },
    oneditsave: function () {
        this.outputProperties = getOutputProperties('update-config-outputs');
    },
};

export default UpdateConfigEditor;
