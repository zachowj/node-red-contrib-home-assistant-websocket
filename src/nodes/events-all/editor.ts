import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaAlert/HaAlert';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorRED } from 'node-red';

import { EntityType, NodeType } from '../../const';
import { element, show } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { onFieldChange } from '../../editor/node-red/fields';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

declare const RED: EditorRED;

interface EventsAllEditorNodeProperties extends HassNodeProperties {
    server: string;
    version: number;
    exposeAsEntityConfig: string;
    eventType: string;
    eventData: Record<string, unknown>;
    waitForRunning: boolean;
    outputProperties: OutputProperty[];

    // Deprecated
    exposeToHomeAssistant: undefined;
    haConfig: undefined;
    event_type: undefined;
}

const EventsAllEditor: EditorNodeDef<EventsAllEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.EventsAll) },
        exposeAsEntityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Switch,
            required: false,
        },
        eventType: { value: '', required: false },
        eventData: {
            value: '',
            // @ts-expect-error - DefinitelyTyped is missing this property
            validate: RED.validators.typedInput({
                allowBlank: true,
            }),
        },
        waitForRunning: { value: true },
        outputProperties: {
            value: [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'eventData',
                },
                {
                    property: 'topic',
                    propertyType: 'msg',
                    value: '$outputData("eventData").event_type',
                    valueType: 'jsonata',
                },
            ],
            validate: validateOutputProperties,
        },

        // Deprecated
        event_type: { value: undefined },
        exposeToHomeAssistant: { value: undefined },
        haConfig: { value: undefined },
    },
    inputs: 0,
    outputs: 1,
    icon: 'ha-events-all.svg',
    paletteLabel: () => i18n('server-events.node.name'),
    label: function () {
        if (this.name) return this.name;
        return this.eventType
            ? i18n('server-events.node.default_name', {
                  eventType: this.eventType,
              })
            : i18n('server-events.node.name');
    },
    labelStyle: ha.labelStyle,
    oneditprepare: function () {
        ha.setup(this);
        haServer.init(this, '#node-input-server');
        exposeNode.init(this);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        const dataRow = element<NRCompoundField>('events-all-event-data');
        dataRow.label = i18n('server-events.label.event_data');
        const data = element<NRTypedInput>('node-input-eventData');
        data.types = ['json'];
        data.label = dataRow.label;

        const eventType = element<HTMLInputElement>('node-input-eventType');
        const alert = element('eventAlert');
        const followEventType = () => {
            const type = eventType.value.trim();
            show(alert, !type);
            eventType.value = type;
        };
        onFieldChange(eventType, followEventType);
        // and as the user types
        eventType.addEventListener('input', followEventType);

        setOutputProperties('events-all-outputs', this.outputProperties, [
            'eventData',
        ]);

        insertSocialBar('events-all');
    },
    oneditsave: function () {
        this.outputProperties = getOutputProperties('events-all-outputs');
    },
};

export default EventsAllEditor;
