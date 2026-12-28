import '@ha-websocket/editor-components/components/FormRow/NRTextField';

import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef } from 'node-red';

import { NodeType } from '../../const';
import { element } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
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
        haServer.init(this, '#node-input-server');

        if (this.entityConfig === '_ADD_') {
            // Node-RED's picker has replaced the input with a select
            element<HTMLSelectElement>('node-input-entityConfig').value =
                '_ADD_';
        }

        setOutputProperties('update-config-outputs', this.outputProperties);

        insertSocialBar('update-config');
    },
    oneditsave: function () {
        this.outputProperties = getOutputProperties('update-config-outputs');
    },
};

export default UpdateConfigEditor;
