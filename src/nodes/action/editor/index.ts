import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaActionForm/HaActionConvert';
import '@ha-websocket/editor-components/components/HaActionForm/HaActionForm';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { HaActionForm } from '@ha-websocket/editor-components/components/HaActionForm/HaActionForm';
import { expressionIsValid } from '@ha-websocket/editor-components/field-problems';
import type { FieldValue } from '@ha-websocket/editor-components/field-schema';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { NodeType, TypedInputTypes } from '../../../const';
import { dataValidator } from '../../../editor/data-validator';
import { element } from '../../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../../editor/ha';
import { i18n } from '../../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../../editor/output-properties-row';
import { OutputProperty } from '../../../editor/types';
import { JSONATA } from '../shared';
import { actionFormLogic } from './form-logic';

interface ActionEditorNodeProperties extends EditorNodeProperties {
    server: any;
    version: number;
    debugenabled: boolean;
    name: string;
    action: string;
    data: string;
    dataType: string;
    floorId?: string[];
    areaId?: string[];
    deviceId?: string[];
    entityId?: string[];
    labelId?: string[];
    mergeContext: string;
    mustacheAltTags: boolean;
    queue: string;
    outputProperties: OutputProperty[];
    blockInputOverrides: boolean;
    actionFields: FieldValue;

    // deprecated but needed for migration
    domain?: string;
    service?: string;
    target: undefined;
    output_location?: string;
    output_location_type?: string;
    service_domain?: string;
    mergecontext?: string;
}

const ActionEditor: EditorNodeDef<ActionEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    icon: 'ha-call-service.svg',
    align: 'right',
    paletteLabel: () => i18n('ha-action.node.name'),
    label: function () {
        return this.name || this.action || i18n('ha-action.node.name');
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.Action) },
        debugenabled: { value: false },
        action: { value: '' },
        floorId: { value: [] },
        areaId: { value: [] },
        deviceId: { value: [] },
        entityId: { value: [] },
        labelId: { value: [] },
        actionFields: {
            value: {},
            // only a broken expression makes the node invalid: a missing
            // required field or a rejected fixed value may still be met by
            // data or the message
            validate: (value: unknown) =>
                Object.values((value ?? {}) as FieldValue).every(
                    (entry) =>
                        entry.type !== JSONATA ||
                        typeof entry.value !== 'string' ||
                        expressionIsValid(entry.value),
                ),
        },
        data: {
            value: '',
            validate: dataValidator(),
        },
        dataType: { value: TypedInputTypes.JSONata },
        mergeContext: { value: '' },
        mustacheAltTags: { value: false },
        outputProperties: {
            value: [],
            validate: validateOutputProperties,
        },
        queue: { value: 'none' },
        blockInputOverrides: { value: true },

        // deprecated but needed for migration
        domain: { value: undefined },
        service: { value: undefined },
        target: { value: undefined },
        output_location: { value: undefined },
        output_location_type: { value: undefined },
        service_domain: { value: undefined },
        mergecontext: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);
        const form = element<HaActionForm>('action-form');
        form.logic = actionFormLogic;
        form.value = {
            action: this.action,
            targets: {
                floor: this.floorId,
                area: this.areaId,
                device: this.deviceId,
                entity: this.entityId,
                label: this.labelId,
            },
            fields: this.actionFields ?? {},
        };
        setOutputProperties('action-outputs', this.outputProperties, [
            'sentData',
            'results',
            'msg',
        ]);
    },
    oneditsave: function () {
        const { action, targets, fields } =
            element<HaActionForm>('action-form').value;
        this.action = action;
        this.floorId = targets.floor;
        this.areaId = targets.area;
        this.deviceId = targets.device;
        this.entityId = targets.entity;
        this.labelId = targets.label;
        this.actionFields = fields;
        this.outputProperties = getOutputProperties('action-outputs');
    },
};

export default ActionEditor;
