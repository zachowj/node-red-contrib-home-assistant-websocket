import '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';

import type { NROutputProperties } from '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';
import { EditorNodeDef, EditorNodeProperties, EditorRED } from 'node-red';

import { EntityType, NodeType } from '../../const';
import * as haOutputs from '../../editor/components/output-properties';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { outputValueTypes } from '../../editor/output-value-types';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputProperty } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

declare const RED: EditorRED;

interface ButtonEditorNodeProperties extends EditorNodeProperties {
    version: number;
    debugenabled: boolean;
    entityConfig: any;
    outputProperties: OutputProperty[];
}

const ButtonEditor: EditorNodeDef<ButtonEditorNodeProperties> = {
    category: NodeCategory.HomeAssistantEntities,
    color: NodeColor.HaBlue,
    inputs: 0,
    outputs: 1,
    icon: 'font-awesome/fa-hand-o-up',
    align: 'left',
    paletteLabel: 'button',
    label: function () {
        return this.name || 'button';
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        version: { value: RED.settings.get('haButtonVersion', 0) },
        debugenabled: { value: false },
        outputs: { value: 1 },
        entityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === 'button',
            required: true,
        },
        outputProperties: {
            value: [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'entityState',
                },
                {
                    property: 'topic',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'triggerId',
                },
                {
                    property: 'data',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'entity',
                },
            ],
            validate: haOutputs.validate,
        },
    },
    oneditprepare: function () {
        ha.setup(this);
        exposeNode.init(this);

        saveEntityType(EntityType.Button);

        const outputs = element<NROutputProperties>('button-outputs');
        outputs.valueTypes = outputValueTypes([
            'entity',
            'entityState',
            'entityId',
        ]) as NROutputProperties['valueTypes'];
        outputs.value = this.outputProperties as NROutputProperties['value'];

        insertSocialBar('button');
    },
    oneditsave: function () {
        this.outputProperties =
            element<NROutputProperties>('button-outputs').value;
    },
};

export default ButtonEditor;
