import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { NROutputProperties } from '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { EditorNodeDef, EditorRED } from 'node-red';

import { EntityType, NodeType } from '../../const';
import * as haOutputs from '../../editor/components/output-properties';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { outputValueTypes } from '../../editor/output-value-types';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

declare const RED: EditorRED;

const element = <T extends HTMLElement>(id: string) =>
    document.getElementById(id) as T;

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
        version: { value: RED.settings.get('serverEventsVersion', 0) },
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
            validate: haOutputs.validate,
        },

        // Deprecated
        event_type: { value: undefined },
        exposeToHomeAssistant: { value: undefined },
        haConfig: { value: undefined },
    },
    inputs: 0,
    outputs: 1,
    icon: 'ha-events-all.svg',
    paletteLabel: 'events: all',
    label: function () {
        return this.name || `events: ${this.eventType || 'all'}`;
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

        $('#node-input-eventType').on(
            'change input',
            function (this: HTMLInputElement) {
                const type = ($(this).val() as string).trim();
                $('#eventAlert').toggle(type.length === 0);
                this.value = type;
            },
        );

        const outputs = element<NROutputProperties>('events-all-outputs');
        outputs.valueTypes = outputValueTypes([
            'eventData',
        ]) as NROutputProperties['valueTypes'];
        outputs.value = this.outputProperties as NROutputProperties['value'];

        insertSocialBar('events-all');
    },
    oneditsave: function () {
        this.outputProperties =
            element<NROutputProperties>('events-all-outputs').value;
    },
};

export default EventsAllEditor;
