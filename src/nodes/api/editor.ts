import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { NROutputProperties } from '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { EditorNodeDef, EditorNodeInstance, EditorRED } from 'node-red';

import { NodeType, TypedInputTypes } from '../../const';
import * as haOutputs from '../../editor/components/output-properties';
import { element } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { outputValueTypes } from '../../editor/output-value-types';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../editor/types';
import { ApiMethod, ApiProtocol } from './const';

declare const RED: EditorRED;

interface ApiEditorNodeProperties extends HassNodeProperties {
    server: any;
    version: number;
    debugenabled: boolean;
    protocol: string;
    method: string;
    path: string;
    data: string;
    dataType: string;
    responseType: string;
    outputProperties: OutputProperty[];
    location?: string;
    locationType?: string;
}

const ApiEditor: EditorNodeDef<ApiEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    icon: 'font-awesome/fa-paper-plane-o',
    paletteLabel: 'API',
    label: function () {
        return this.name || 'API';
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: RED.settings.get('haApiVersion', 0) },
        debugenabled: { value: false },
        protocol: { value: ApiProtocol.Websocket },
        method: { value: ApiMethod.Get },
        path: { value: '' },
        data: {
            value: '',
            // @ts-expect-error - DefinitelyTyped is missing this property
            validate: RED.validators.typedInput({
                type: 'dateType',
                allowBlank: true,
            }),
        },
        dataType: { value: TypedInputTypes.JSONata },
        responseType: { value: 'json' },
        outputProperties: {
            value: [
                {
                    property: 'payload',
                    propertyType: TypedInputTypes.Message,
                    value: '',
                    valueType: 'results',
                },
            ],
            validate: haOutputs.validate,
        },
        // deprecated but still needed for imports of old flows
        location: { value: undefined },
        locationType: { value: undefined },
    },
    oneditprepare: function (
        this: EditorNodeInstance<ApiEditorNodeProperties>,
    ) {
        ha.setup(this);
        haServer.init(this, '#node-input-server');

        const dataRow = element<NRCompoundField>('api-data');
        const data = element<NRTypedInput>('node-input-data');
        data.types = [TypedInputTypes.JSONata, TypedInputTypes.JSON];

        $('#node-input-protocol').on('change', function () {
            const isHttp = $(this).val() === ApiProtocol.Http;
            $('.http').toggle(isHttp);
            $('#node-input-method').trigger('change');
        });

        $('#node-input-method').on('change', function () {
            const method = $('#node-input-method').val() as ApiMethod;
            const label =
                $('#node-input-protocol').val() === ApiProtocol.Http &&
                [ApiMethod.Get, ApiMethod.Delete].includes(method)
                    ? 'parameters'
                    : 'data';

            dataRow.label = i18n(`ha-api.label.${label}`);
            data.label = dataRow.label;
            // a websocket call needs data with a `type`
            data.allowBlank =
                $('#node-input-protocol').val() === ApiProtocol.Http;
        });
        // the rows above are wired up: show the stored protocol and method
        $('#node-input-protocol').trigger('change');

        const outputs = element<NROutputProperties>('api-outputs');
        outputs.valueTypes = outputValueTypes([
            'results',
        ]) as NROutputProperties['valueTypes'];
        outputs.value = this.outputProperties as NROutputProperties['value'];

        insertSocialBar('API');
    },
    oneditsave: function (this: EditorNodeInstance<ApiEditorNodeProperties>) {
        this.outputProperties =
            element<NROutputProperties>('api-outputs').value;
    },
};

export default ApiEditor;
