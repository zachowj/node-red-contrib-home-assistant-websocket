import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaPropertyCombobox/HaPropertyCombobox';
import '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { HaPropertyCombobox } from '@ha-websocket/editor-components/components/HaPropertyCombobox/HaPropertyCombobox';
import type { HaEntitySelector } from '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import {
    EntityStateCastType,
    EntityType,
    NodeType,
    TypedInputTypes,
} from '../../const';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { showRowsWhen } from '../../editor/node-red/fields';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import { requireValue } from '../../editor/required-field';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputProperty } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

interface TimeEditorNodeProperties extends EditorNodeProperties {
    server: string;
    version: number;
    entityId: string;
    property: string;
    offset: string;
    offsetType: string;
    offsetUnits: string;
    randomOffset: boolean;
    repeatDaily: boolean;
    outputProperties: OutputProperty[];
    sunday: boolean;
    monday: boolean;
    tuesday: boolean;
    wednesday: boolean;
    thursday: boolean;
    friday: boolean;
    saturday: boolean;
    exposeAsEntityConfig: string;
    ignorePastDate: boolean;

    // deprecated but still needed for imports of old flows
    debugenabled: undefined;
    exposeToHomeAssistant: undefined;
    haConfig: undefined;
    payload: undefined;
    payloadType: undefined;
}

const TimeEditor: EditorNodeDef<TimeEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    outputs: 1,
    icon: 'font-awesome/fa-clock-o',
    paletteLabel: () => i18n('ha-time.node.name'),
    label: function () {
        return (
            this.name ||
            (this.entityId
                ? `${this.entityId}.${this.property || 'state'}`
                : i18n('ha-time.node.name'))
        );
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.Time) },
        exposeAsEntityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Switch,
            required: false,
        },
        entityId: { value: '', required: true },
        property: { value: '' },
        offset: { value: '0' },
        offsetType: { value: 'num' },
        offsetUnits: { value: 'minutes' },
        randomOffset: { value: false },
        repeatDaily: { value: false },
        outputProperties: {
            value: [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: EntityStateCastType.String,
                    valueType: 'entityState',
                },
                {
                    property: 'data',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'entity',
                },
                {
                    property: 'topic',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'triggerId',
                },
            ],
            validate: validateOutputProperties,
        },
        sunday: { value: true },
        monday: { value: true },
        tuesday: { value: true },
        wednesday: { value: true },
        thursday: { value: true },
        friday: { value: true },
        saturday: { value: true },
        ignorePastDate: { value: true },

        // deprecated but still needed for imports of old flows
        debugenabled: { value: undefined },
        exposeToHomeAssistant: { value: undefined },
        haConfig: { value: undefined },
        payload: { value: undefined },
        payloadType: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);

        const entity = element<HaEntitySelector>('node-input-entityId');
        const property = element<HaPropertyCombobox>('node-input-property');
        haServer.init(this, '#node-input-server', (serverId) => {
            entity.serverId = serverId;
            property.serverId = serverId;
        });
        entity.serverId = haServer.getSelectedServerId();
        entity.label = i18n('home-assistant.common.entity_id');
        requireValue(entity);

        property.serverId = entity.serverId;
        property.label = i18n('editor-components.common.property');
        const followEntity = () => {
            property.entityId = String(entity.value ?? '');
        };
        entity.addEventListener('change', followEntity);
        followEntity();

        exposeNode.init(this);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        const offsetRow = element<NRCompoundField>('time-offset');
        offsetRow.label = i18n('home-assistant.common.offset');
        const offset = element<NRTypedInput>('node-input-offset');
        offset.types = [TypedInputTypes.Number, TypedInputTypes.JSONata];
        offset.label = offsetRow.label;

        showRowsWhen(
            '#days-of-the-week',
            '#node-input-repeatDaily',
            (repeatDaily) => repeatDaily === true,
        );

        setOutputProperties('time-outputs', this.outputProperties, [
            'entityState',
            'entityId',
            'entity',
            'timeSinceChangedMs',
        ]);

        insertSocialBar('time');
    },
    oneditsave: function () {
        this.outputProperties = getOutputProperties('time-outputs');
    },
};

export default TimeEditor;
