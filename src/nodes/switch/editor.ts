import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';

import type { NRCheckbox } from '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef } from 'node-red';

import { EntityStateCastType, EntityType, NodeType } from '../../const';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import { showRowsWhen } from '../../editor/node-red/fields';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

interface SwitchEditorNodeProperties extends HassNodeProperties {
    enableInput: boolean;
    entityConfig: any;
    outputOnStateChange: boolean;
    outputProperties: OutputProperty[];
}

const SwitchEditor: EditorNodeDef<SwitchEditorNodeProperties> = {
    category: NodeCategory.HomeAssistantEntities,
    color: NodeColor.HaBlue,
    inputs: 0,
    outputs: 1,
    icon: 'font-awesome/fa-toggle-on',
    align: 'left',
    paletteLabel: () => i18n('ha-switch.node.name'),
    label: function () {
        return this.name || i18n('ha-switch.node.name');
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        version: { value: getCurrentVersion(NodeType.Switch) },
        debugenabled: { value: false },
        inputs: { value: 0 },
        outputs: { value: 2 },
        entityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === 'switch',
            required: true,
        },
        enableInput: { value: false },
        outputOnStateChange: { value: false },
        outputProperties: {
            value: [
                {
                    property: 'outputType',
                    propertyType: 'msg',
                    value: 'state change',
                    valueType: 'str',
                },
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: EntityStateCastType.String,
                    valueType: 'entityState',
                },
            ],
            validate: validateOutputProperties,
        },
    },
    oneditprepare: function () {
        ha.setup(this);
        exposeNode.init(this);

        saveEntityType(EntityType.Switch);

        setOutputProperties('switch-outputs', this.outputProperties, [
            'entityState',
        ]);

        showRowsWhen(
            '#ha-custom-ouputs',
            '#node-input-outputOnStateChange',
            (checked) => checked === true,
        );

        insertSocialBar('switch');
    },
    oneditsave: function () {
        this.outputProperties = getOutputProperties('switch-outputs');
        const enableInput = element<NRCheckbox>('node-input-enableInput');
        element<HTMLInputElement>('node-input-inputs').value =
            enableInput.checked ? '1' : '0';
    },
};

export default SwitchEditor;
