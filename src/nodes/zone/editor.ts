import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';
import '@ha-websocket/editor-components/components/NREditableList/NREditableList';

import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import { html } from '@ha-websocket/editor-components/template';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { EntityType, NodeType } from '../../const';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { requireItems } from '../../editor/required-field';
import { insertSocialBar } from '../../editor/socialbar';
import { saveEntityType } from '../entity-config/editor/helpers';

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

const listElement = (id: string) => element<NREditableList<string>>(id);

/** The list's ids as they are stored: no whitespace, blanks or repeats. */
function cleanIds(id: string): string[] {
    const ids = listElement(id).value.map((value) =>
        String(value).replace(/\s/g, ''),
    );
    return Array.from(new Set(ids.filter(Boolean)));
}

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

        let serverId = '';
        const setList = (
            id: string,
            values: string[] | undefined,
            {
                label,
                rowLabel,
                domain,
            }: { label: string; rowLabel: string; domain: string },
        ) => {
            const rows = listElement(id);
            rows.label = label;
            rows.renderItem = (value, _index, update) =>
                html`<ha-ws-entity-selector
                    bare
                    label=${rowLabel}
                    domain=${domain}
                    server-id=${serverId}
                    .value=${value}
                    @value-changed=${(e: CustomEvent<{ value: string }>) =>
                        update(e.detail.value)}
                ></ha-ws-entity-selector>`;
            rows.value = [...(values ?? [])];
            requireItems(rows);
        };

        haServer.init(this, '#node-input-server', (id) => {
            serverId = id;
            listElement('zone-entities').requestUpdate();
            listElement('zone-zones').requestUpdate();
        });
        serverId = haServer.getSelectedServerId();
        exposeNode.init(this);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        setList('zone-entities', this.entities, {
            label: i18n('home-assistant.common.entities'),
            rowLabel: i18n('editor-components.common.kind.entity'),
            domain: 'person device_tracker',
        });
        setList('zone-zones', this.zones, {
            label: i18n('ha-zone.label.zones'),
            rowLabel: i18n('ha-zone.label.zone'),
            domain: 'zone',
        });

        insertSocialBar('zone');
    },
    oneditsave: function () {
        this.entities = cleanIds('zone-entities');
        this.zones = cleanIds('zone-zones');
    },
};

export default ZoneEditor;
