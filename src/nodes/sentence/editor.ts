import '@ha-websocket/editor-components/components/NREditableList/NREditableList';

import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import { html } from '@ha-websocket/editor-components/template';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { EntityType, NodeType, TypedInputTypes } from '../../const';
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
import { saveEntityType } from '../entity-config/editor/helpers';
import { SentenceMode, SentenceResponseType } from './const';

interface SentenceEditorNodeProperties extends EditorNodeProperties {
    server: string;
    version: number;
    mode: SentenceMode;
    sentences: string[];
    response: string;
    responseTimeout: number;
    responseType: TypedInputTypes;
    triggerResponse: string;
    triggerResponseType: SentenceResponseType;
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

const SentenceEditor: EditorNodeDef<SentenceEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    outputs: 1,
    outputLabels: '',
    icon: 'font-awesome/fa-comment-o',
    paletteLabel: 'sentence',
    label: function () {
        return this.name || `sentence`;
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.Sentence) },
        inputs: { value: 0 },
        outputs: { value: 1 },
        exposeAsEntityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Switch,
            required: false,
        },
        mode: { value: SentenceMode.Trigger },
        sentences: {
            value: [],
            validate: function (s) {
                return s.length > 0 || this.mode !== SentenceMode.Trigger;
            },
        },
        response: { value: '' },
        responseType: { value: TypedInputTypes.String },
        triggerResponse: { value: '' },
        triggerResponseType: { value: SentenceResponseType.Fixed },
        responseTimeout: { value: 1000 },
        outputProperties: {
            value: [
                {
                    property: 'topic',
                    propertyType: TypedInputTypes.Message,
                    value: '',
                    valueType: TypedInputTypes.TriggerId,
                },
                {
                    property: 'payload',
                    propertyType: TypedInputTypes.Message,
                    value: '',
                    valueType: TypedInputTypes.TriggerId,
                },
            ],
            validate: haOutputs.validate,
        },
    },
    oneditprepare: function () {
        ha.setup(this);
        haServer.init(this, '#node-input-server');
        exposeNode.init(this);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        const sentences = element<NREditableList<string>>('sentences');
        sentences.label = i18n('ha-sentence.label.sentences');
        sentences.createItem = () => '';
        sentences.renderItem = (value, _index, update) =>
            html`<input
                type="text"
                aria-label=${i18n('ha-sentence.label.sentence')}
                .value=${value}
                @input=${(event: Event) =>
                    update((event.target as HTMLInputElement).value)}
            />`;
        sentences.value = this.sentences.length ? [...this.sentences] : [''];

        // Handle mode change
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        const _self = this;
        $('#node-input-mode').on('change', function (this: HTMLSelectElement) {
            $('#node-input-inputs').val(
                this.value === SentenceMode.Trigger ? 0 : 1,
            );
            const mode = $('#node-input-mode').val() as SentenceMode;
            $('.sentence-trigger').toggle(mode === SentenceMode.Trigger);
            $('.sentence-response').toggle(mode === SentenceMode.Response);
            $('#node-input-response').typedInput({
                types: [
                    TypedInputTypes.String,
                    TypedInputTypes.JSONata,
                    TypedInputTypes.Message,
                    TypedInputTypes.Flow,
                    TypedInputTypes.Global,
                ],
                typeField: '#node-input-responseType',
                // @ts-expect-error - DefinitelyTyped is wrong typedInput can take a object as a parameter
                type: _self.responseType,
            });
        });

        $('#node-input-triggerResponseType')
            .on('change', function (this: HTMLSelectElement) {
                const type = this.value as SentenceResponseType;
                $('#node-input-responseTimeout')
                    .parent()
                    .toggle(type === SentenceResponseType.Dynamic);
                $('#node-input-triggerResponse')
                    .siblings('label')
                    .text(
                        i18n(
                            type === SentenceResponseType.Fixed
                                ? 'ha-sentence.label.response'
                                : 'ha-sentence.label.fallback_response',
                        ),
                    );
            })
            .trigger('change');

        setOutputProperties('sentence-outputs', this.outputProperties, [
            TypedInputTypes.TriggerId,
            TypedInputTypes.Results,
            TypedInputTypes.DeviceId,
        ]);

        insertSocialBar('sentence');
    },
    oneditsave: function () {
        this.sentences = element<NREditableList<string>>(
            'sentences',
        ).value.filter((value) => !!value);
        this.outputProperties = getOutputProperties('sentence-outputs');
    },
};

export default SentenceEditor;
