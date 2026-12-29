import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaEntityList/HaEntityList';

import type { HaEntityList } from '@ha-websocket/editor-components/components/HaEntityList/HaEntityList';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { EntityType, NodeType } from '../../const';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import { insertSocialBar } from '../../editor/socialbar';
import { saveEntityType } from '../entity-config/editor/helpers';
import { savedIds } from './editorSave';

interface ZoneEditorNodeProperties extends EditorNodeProperties {
    server: string;
    version: number;
    entities: string[];
    event: 'enter' | 'leave' | 'enter_leave';
    zones: string[];
    exposeAsEntityConfig: string;

    // deprecated but needed for migration
    exposeToHomeAssistant: undefined;
    haConfig: undefined;
}

const listElement = (id: string) => element<HaEntityList>(id);

const ZoneEditor: EditorNodeDef<ZoneEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    outputs: 1,
    icon: 'font-awesome/fa-map-marker',
    paletteLabel: () => i18n('ha-zone.node.name'),
    label: function () {
        return this.name || i18n('ha-zone.node.name');
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.Zone) },
        exposeAsEntityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Switch,
            required: false,
        },
        entities: {
            value: [''],
            required: true,
            validate: (v) => !!v.length,
        },
        event: { value: 'enter' },
        zones: {
            value: [''],
            required: true,
            validate: (v) => !!v.length,
        },

        // deprecated but still needed for imports of old flows
        exposeToHomeAssistant: { value: undefined },
        haConfig: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);

        exposeNode.init(this);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        listElement('zone-entities').value = [...(this.entities ?? [])];
        listElement('zone-zones').value = [...(this.zones ?? [])];

        insertSocialBar('zone');
    },
    oneditsave: function () {
        this.entities = savedIds(listElement('zone-entities').value);
        this.zones = savedIds(listElement('zone-zones').value);
    },
};

export default ZoneEditor;
