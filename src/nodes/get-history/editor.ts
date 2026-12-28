import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { HaEntitySelector } from '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { NodeType, TypedInputTypes } from '../../const';
import { element } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { onFieldChange, showRowsWhen } from '../../editor/node-red/fields';
import { insertSocialBar } from '../../editor/socialbar';
import { EntityFilterType, OutputType } from './const';

interface GetHistoryEditorNodeProperties extends EditorNodeProperties {
    server: string;
    version: number;
    startDate: string;
    endDate: string;
    entityId: string;
    entityIdType: EntityFilterType;
    useRelativeTime: boolean;
    relativeTime: string;
    flatten: boolean;
    outputType: OutputType;
    outputLocationType: TypedInputTypes;
    outputLocation: string;

    // deprecated
    startdate: undefined;
    enddate: undefined;
    entityid: undefined;
    entityidtype: undefined;
    output_type: undefined;
    output_location_type: undefined;
    output_location: undefined;
}

const GetHistoryEditor: EditorNodeDef<GetHistoryEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    icon: 'ha-get-history.svg',
    paletteLabel: () => i18n('api-get-history.node.name'),
    label: function () {
        if (this.name) {
            return this.name;
        }
        if (this.useRelativeTime && this.relativeTime) {
            return this.relativeTime;
        } else if (this.startDate) {
            const startDate = new Date(this.startDate);
            return `${startDate.toLocaleDateString()} ${startDate.toLocaleTimeString()}`;
        }
        return i18n('api-get-history.node.name');
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.GetHistory) },
        startDate: { value: '' },
        endDate: { value: '' },
        entityId: { value: '' },
        entityIdType: { value: EntityFilterType.Equals },
        useRelativeTime: { value: true },
        relativeTime: { value: '' },
        flatten: { value: true },
        outputType: { value: OutputType.Array },
        outputLocationType: { value: TypedInputTypes.Message },
        outputLocation: { value: 'payload' },

        // deprecated
        startdate: { value: undefined },
        enddate: { value: undefined },
        entityid: { value: undefined },
        entityidtype: { value: undefined },
        output_type: { value: undefined },
        output_location_type: { value: undefined },
        output_location: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);
        const entity = element<HaEntitySelector>('node-input-entityId');
        haServer.init(this, '#node-input-server', (serverId) => {
            entity.serverId = serverId;
        });
        entity.serverId = haServer.getSelectedServerId();
        const entityRow = element<NRCompoundField>('get-history-entity');
        entityRow.label = i18n('home-assistant.common.entity_id');
        entity.label = entityRow.label;

        // a pattern is typed, with a preview, not picked
        onFieldChange<HTMLSelectElement>(
            '#node-input-entityIdType',
            (type) => {
                entity.regex = type.value === EntityFilterType.Regex;
            },
            { immediate: true },
        );

        showRowsWhen(
            '.relative_row',
            '#node-input-useRelativeTime',
            (relative) => relative === true,
        );
        showRowsWhen(
            '.date_row',
            '#node-input-useRelativeTime',
            (relative) => relative === false,
        );

        const locationRow = element<NRCompoundField>(
            'get-history-output-location',
        );
        locationRow.label = i18n('home-assistant.common.output_location');
        const location = element<NRTypedInput>('node-input-outputLocation');
        location.types = [
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
        ];
        location.label = locationRow.label;

        showRowsWhen(
            '.output-option',
            '#node-input-outputType',
            (type) => type === OutputType.Array,
        );

        insertSocialBar('get-history');
    },
};

export default GetHistoryEditor;
