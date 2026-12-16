import '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import '@ha-websocket/editor-components/components/NRSelect/NRSelect';

import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import type { NRSelectItem } from '@ha-websocket/editor-components/components/NRSelect/NRSelect';
import { html } from '@ha-websocket/editor-components/template';
import { EditorNodeDef, EditorNodeProperties, EditorRED } from 'node-red';

import { EntityType, NodeType, TAGS_ALL } from '../../const';
import * as haOutputs from '../../editor/components/output-properties';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputProperty } from '../../editor/types';
import { HassTag } from '../../types/home-assistant';
import { saveEntityType } from '../entity-config/editor/helpers';

declare const RED: EditorRED;

interface TagEditorNodeProperties extends EditorNodeProperties {
    server: string;
    version: number;
    tags: string[];
    devices?: string[];
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;

    // deprecated
    exposeToHomeAssistant: undefined;
    haConfig: undefined;
}

const TagEditor: EditorNodeDef<TagEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    outputs: 1,
    icon: 'font-awesome/fa-tag',
    paletteLabel: 'tag',
    label: function () {
        return this.name || 'tag';
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: RED.settings.get('haTagVersion', 0) },
        exposeAsEntityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Switch,
            required: false,
        },
        tags: {
            value: [''],
            required: true,
            // Node-RED types every value here as a string
            validate: (v) =>
                (v as unknown as string[]).some((tag) => tag.trim()),
        },
        devices: {
            value: [],
        },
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
                    value: '',
                    valueType: 'triggerId',
                },
            ],
            validate: haOutputs.validate,
        },

        // deprecated but still needed for imports of old flows
        exposeToHomeAssistant: { value: undefined },
        haConfig: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);
        exposeNode.init(this);
        let tags: HassTag[] = [];
        const tagList = element<NREditableList<string>>('tags');
        const deviceList = element<NREditableList<string>>('devices');
        const tagOptions = (): NRSelectItem[] => [
            {
                value: TAGS_ALL,
                label: i18n('ha-tag.label.all_tags'),
            },
            ...tags.map((tag) => ({
                value: tag.id,
                label: tag.name || tag.id,
            })),
        ];

        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        tagList.label = i18n('ha-tag.label.tags');
        tagList.createItem = () => TAGS_ALL;
        tagList.renderItem = (value, _index, update) =>
            html`<ha-ws-select
                label=${i18n('ha-tag.label.tag')}
                .items=${tagOptions()}
                .value=${value}
                @value-changed=${(event: CustomEvent<{ value: string }>) =>
                    update(event.detail.value)}
            ></ha-ws-select>`;
        tagList.value = [...this.tags];

        deviceList.label = i18n('ha-tag.label.devices');
        deviceList.createItem = () => '';
        deviceList.renderItem = (value, _index, update) =>
            html`<input
                type="text"
                aria-label=${i18n('ha-tag.label.device_id')}
                .value=${value}
                @input=${(event: Event) =>
                    update((event.target as HTMLInputElement).value)}
            />`;
        deviceList.value = [...(this.devices ?? [])];

        const refreshButton = element<HTMLButtonElement>(
            'ha-tag-update-tag-list',
        );
        const refreshLabel = i18n('ha-tag.label.refresh_tag_list');
        refreshButton.setAttribute('aria-label', refreshLabel);
        refreshButton.title = refreshLabel;
        refreshButton.addEventListener('click', () => {
            haServer.getJSON(updateTagList, 'tags', {
                params: { update: true },
            });
        });

        const tagCountUpdate = () => {
            $('#no-tags-found').toggle(tags.length === 0);
        };

        function sortByName(a: HassTag, b: HassTag) {
            const aName = a.name || a.tag_id;
            const bName = b.name || b.tag_id;
            if (aName === bName) return 0;
            return aName.localeCompare(bName);
        }

        const updateTagList = (data: HassTag[]) => {
            tags = data.sort(sortByName);
            tagList.requestUpdate();
            tagCountUpdate();
        };

        haServer.init(this, '#node-input-server');
        haServer.autocomplete('tags', (data: HassTag[]) => {
            updateTagList(data);
        });

        setOutputProperties('tag-outputs', this.outputProperties, [
            'eventData',
            'tagId',
        ]);

        insertSocialBar('tag');
    },
    oneditsave: function () {
        this.tags = Array.from(
            new Set(
                element<NREditableList<string>>('tags').value.filter((tag) =>
                    tag.trim(),
                ),
            ),
        );
        this.devices = Array.from(
            new Set(
                element<NREditableList<string>>('devices').value.filter(
                    (value) => value.trim().replace(/\s/g, '').length,
                ),
            ),
        );
        this.outputProperties = getOutputProperties('tag-outputs');
    },
};

export default TagEditor;
