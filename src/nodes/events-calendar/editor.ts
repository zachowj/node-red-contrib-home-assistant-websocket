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

import { EntityType, NodeType, TimeUnit, TypedInputTypes } from '../../const';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import { requireValue } from '../../editor/required-field';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputProperty } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';
import { CalendarEventType } from './const';

interface EventsCalendarEditorNodeProperties extends EditorNodeProperties {
    version: number;
    server: string;
    exposeAsEntityConfig: string;
    entityId: string;
    filter?: string;
    filterType: string;
    eventType: string;
    offset: number;
    offsetType: string;
    offsetUnits: string;
    outputProperties: OutputProperty[];
}

const EventsCalendarEditor: EditorNodeDef<EventsCalendarEditorNodeProperties> =
    {
        category: NodeCategory.HomeAssistant,
        color: NodeColor.HaBlue,
        inputs: 0,
        outputs: 1,
        outputLabels: () => i18n('ha-events-calendar.node.output'),
        icon: 'ha-events-calendar.svg',
        paletteLabel: () => i18n('ha-events-calendar.node.name'),
        label: function () {
            return this.name || i18n('ha-events-calendar.node.default_name');
        },
        labelStyle: ha.labelStyle,
        defaults: {
            name: { value: '' },
            version: { value: getCurrentVersion(NodeType.EventsCalendar) },
            server: { value: '', type: NodeType.Server, required: true },
            exposeAsEntityConfig: {
                value: '',
                type: NodeType.EntityConfig,
                // @ts-ignore - DefinitelyTyped is missing this property
                filter: (config) => config.entityType === EntityType.Switch,
                required: false,
            },
            entityId: { value: '', required: true },
            filter: { value: '' },
            filterType: { value: TypedInputTypes.String, required: true },
            eventType: { value: CalendarEventType.Start, required: true },
            offset: { value: 0, required: true },
            offsetType: { value: TypedInputTypes.Number, required: true },
            offsetUnits: { value: TimeUnit.Minutes, required: true },
            outputProperties: {
                value: [
                    {
                        property: 'payload',
                        propertyType: TypedInputTypes.Message,
                        value: '',
                        valueType: 'calendarItem',
                    },
                ],
                validate: validateOutputProperties,
            },
        },
        oneditprepare: function () {
            ha.setup(this);

            const calendar = element<HaEntitySelector>('node-input-entityId');
            haServer.init(this, '#node-input-server', (serverId) => {
                calendar.serverId = serverId;
            });
            calendar.serverId = haServer.getSelectedServerId();
            calendar.label = i18n('ha-events-calendar.label.entity_id');
            requireValue(calendar);

            exposeNode.init(this);
            saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

            const offsetRow = element<NRCompoundField>(
                'events-calendar-offset',
            );
            offsetRow.label = i18n('home-assistant.common.offset');
            const offset = element<NRTypedInput>('node-input-offset');
            offset.types = [TypedInputTypes.Number, TypedInputTypes.JSONata];
            offset.label = offsetRow.label;
            requireValue(offsetRow, offset);

            const filterRow = element<NRCompoundField>(
                'events-calendar-filter',
            );
            filterRow.label = i18n('ha-events-calendar.label.filter');
            const filter = element<NRTypedInput>('node-input-filter');
            filter.types = [TypedInputTypes.String, TypedInputTypes.JSONata];
            filter.label = filterRow.label;

            setOutputProperties(
                'events-calendar-outputs',
                this.outputProperties,
                ['calendarItem'],
            );

            insertSocialBar('events-calendar');
        },
        oneditsave: function () {
            this.outputProperties = getOutputProperties(
                'events-calendar-outputs',
            );
        },
    };

export default EventsCalendarEditor;
