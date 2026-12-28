import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { NodeType, TypedInputTypes } from '../../const';
import { dataValidator } from '../../editor/data-validator';
import { element } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { insertSocialBar } from '../../editor/socialbar';

interface FireEventEditorNodeProperties extends EditorNodeProperties {
    server: string;
    version: number;
    event: string;
    data: string;
    dataType: TypedInputTypes;
}

const FireEventEditor: EditorNodeDef<FireEventEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    icon: 'ha-fire-event.svg',
    align: 'right',
    paletteLabel: () => i18n('ha-fire-event.node.name'),
    label: function () {
        return (
            this.name ||
            i18n('ha-fire-event.node.default_name', {
                event: String(this.event),
            })
        );
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.FireEvent) },
        event: { value: '' },
        data: {
            value: '',
            validate: dataValidator(),
        },
        dataType: { value: TypedInputTypes.JSONata },
    },
    oneditprepare: function () {
        ha.setup(this);
        haServer.init(this, '#node-input-server');

        const dataRow = element<NRCompoundField>('fire-event-data');
        dataRow.label = i18n('home-assistant.common.data');
        const data = element<NRTypedInput>('node-input-data');
        data.types = [TypedInputTypes.JSON, TypedInputTypes.JSONata];
        data.label = dataRow.label;

        insertSocialBar('fire-event');
    },
};

export default FireEventEditor;
