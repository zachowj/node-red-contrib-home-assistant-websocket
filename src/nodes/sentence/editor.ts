import '@ha-websocket/editor-components/components/FormRow/NRNumberField';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { NRTextField } from '@ha-websocket/editor-components/components/FormRow/NRTextField';
import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { html } from '@ha-websocket/editor-components/template';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { EntityType, NodeType, TypedInputTypes } from '../../const';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { onFieldChange, showRowsWhen } from '../../editor/node-red/fields';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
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
    paletteLabel: () => i18n('ha-sentence.node.name'),
    label: function () {
        return this.name || i18n('ha-sentence.node.name');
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
            validate: validateOutputProperties,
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

        const responseRow = element<NRCompoundField>('sentence-response-row');
        responseRow.label = i18n('ha-sentence.label.response');
        const response = element<NRTypedInput>('node-input-response');
        response.types = [
            TypedInputTypes.String,
            TypedInputTypes.JSONata,
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
        ];
        response.label = responseRow.label;

        onFieldChange<HTMLSelectElement>('#node-input-mode', ({ value }) => {
            element<HTMLInputElement>('node-input-inputs').value =
                value === SentenceMode.Trigger ? '0' : '1';
        });
        showRowsWhen(
            '.sentence-trigger',
            '#node-input-mode',
            (mode) => mode === SentenceMode.Trigger,
        );
        showRowsWhen(
            '.sentence-response',
            '#node-input-mode',
            (mode) => mode === SentenceMode.Response,
        );

        showRowsWhen(
            '#node-input-responseTimeout',
            '#node-input-triggerResponseType',
            (type) => type === SentenceResponseType.Dynamic,
        );
        const triggerResponse = element<NRTextField>(
            'node-input-triggerResponse',
        );
        onFieldChange<HTMLSelectElement>(
            '#node-input-triggerResponseType',
            ({ value }) => {
                triggerResponse.label = i18n(
                    value === SentenceResponseType.Fixed
                        ? 'ha-sentence.label.response'
                        : 'ha-sentence.label.fallback_response',
                );
            },
            { immediate: true },
        );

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
