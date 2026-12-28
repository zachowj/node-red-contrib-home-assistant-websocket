import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { NRSelectField } from '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeInstance } from 'node-red';

import { NodeType, TypedInputTypes } from '../../const';
import { dataValidator } from '../../editor/data-validator';
import { element } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { onFieldChange, showRowsWhen } from '../../editor/node-red/fields';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../editor/types';
import { ApiMethod, ApiProtocol } from './const';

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
    paletteLabel: () => i18n('ha-api.node.name'),
    label: function () {
        return this.name || i18n('ha-api.node.name');
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.API) },
        debugenabled: { value: false },
        protocol: { value: ApiProtocol.Websocket },
        method: { value: ApiMethod.Get },
        path: { value: '' },
        data: {
            value: '',
            validate: dataValidator(),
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
            validate: validateOutputProperties,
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

        showRowsWhen(
            '.http',
            '#node-input-protocol',
            (protocol) => protocol === ApiProtocol.Http,
        );

        // the data row is named after what the request sends
        const protocol = element<NRSelectField>('node-input-protocol');
        const method = element<NRSelectField>('node-input-method');
        const updateData = () => {
            const isHttp = protocol.value === ApiProtocol.Http;
            const label =
                isHttp &&
                [ApiMethod.Get, ApiMethod.Delete].includes(
                    method.value as ApiMethod,
                )
                    ? 'ha-api.label.parameters'
                    : 'home-assistant.common.data';

            dataRow.label = i18n(label);
            data.label = dataRow.label;
            // a websocket call needs data with a `type`
            data.allowBlank = isHttp;
        };
        onFieldChange(protocol, updateData);
        onFieldChange(method, updateData, { immediate: true });

        setOutputProperties('api-outputs', this.outputProperties, ['results']);

        insertSocialBar('api');
    },
    oneditsave: function (this: EditorNodeInstance<ApiEditorNodeProperties>) {
        this.outputProperties = getOutputProperties('api-outputs');
    },
};

export default ApiEditor;
