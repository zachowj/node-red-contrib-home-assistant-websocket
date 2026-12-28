import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaAlert/HaAlert';
import '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import '@ha-websocket/editor-components/components/NRSelect/NRSelect';

import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import type { NRSelectItem } from '@ha-websocket/editor-components/components/NRSelect/NRSelect';
import { html } from '@ha-websocket/editor-components/template';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { EntityType, NodeType, TAGS_ALL } from '../../const';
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
import { requireItems } from '../../editor/required-field';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputProperty } from '../../editor/types';
import { isNonBlank } from '../../helpers/utils';
import { HassTag } from '../../types/home-assistant';
import { saveEntityType } from '../entity-config/editor/helpers';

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
    paletteLabel: () => i18n('ha-tag.node.name'),
    label: function () {
        return this.name || i18n('ha-tag.node.name');
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.Tag) },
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
            validate: function (v) {
                // typed as one tag, but Node-RED passes the whole list
                return (v as unknown as string[]).some(isNonBlank);
            },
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
            validate: validateOutputProperties,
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
        requireItems(tagList);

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

        function sortByName(a: HassTag, b: HassTag) {
            const aName = a.name || a.tag_id;
            const bName = b.name || b.tag_id;
            if (aName === bName) return 0;
            return aName.localeCompare(bName);
        }

        const updateTagList = (data: HassTag[]) => {
            tags = data.sort(sortByName);
            tagList.requestUpdate();
            element('no-tags-found').hidden = tags.length > 0;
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
        const savedList = (id: string) =>
            Array.from(
                new Set(
                    element<NREditableList<string>>(id).value.filter(
                        isNonBlank,
                    ),
                ),
            );
        this.tags = savedList('tags');
        this.devices = savedList('devices');
        this.outputProperties = getOutputProperties('tag-outputs');
    },
};

export default TagEditor;
