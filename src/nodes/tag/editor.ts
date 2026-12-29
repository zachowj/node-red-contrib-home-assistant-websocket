import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaStringList/HaStringList';
import '@ha-websocket/editor-components/components/HaTagList/HaTagList';

import type { HaStringList } from '@ha-websocket/editor-components/components/HaStringList/HaStringList';
import type { HaTagList } from '@ha-websocket/editor-components/components/HaTagList/HaTagList';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { EntityType, NodeType, TAGS_ALL } from '../../const';
import { element } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputProperty } from '../../editor/types';
import { isNonBlank } from '../../helpers/utils';
import { savedList } from './editorSave';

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
        const tagList = element<HaTagList>('tags');
        tagList.allValue = TAGS_ALL;
        tagList.value = [...this.tags];

        element<HaStringList>('devices').value = [...(this.devices ?? [])];

        setOutputProperties('tag-outputs', this.outputProperties, [
            'eventData',
            'tagId',
        ]);

        insertSocialBar('tag');
    },
    oneditsave: function () {
        this.tags = savedList(element<HaTagList>('tags').value);
        this.devices = savedList(element<HaStringList>('devices').value);
        this.outputProperties = getOutputProperties('tag-outputs');
    },
};

export default TagEditor;
