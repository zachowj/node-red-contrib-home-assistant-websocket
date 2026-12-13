import '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';

import type { NROutputProperties } from '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';
import { EditorNodeDef, EditorRED } from 'node-red';

import { NodeType } from '../../const';
import * as haOutputs from '../../editor/components/output-properties';
import { element } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { outputValueTypes } from '../../editor/output-value-types';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../editor/types';

declare const RED: EditorRED;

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
        version: { value: RED.settings.get('haSensorVersion', 0) },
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

        const outputs = element<NROutputProperties>('update-config-outputs');
        outputs.valueTypes =
            outputValueTypes() as NROutputProperties['valueTypes'];
        outputs.value = this.outputProperties as NROutputProperties['value'];

        insertSocialBar('update-config');
    },
    oneditsave: function () {
        this.outputProperties = element<NROutputProperties>(
            'update-config-outputs',
        ).value;
    },
};

export default UpdateConfigEditor;
