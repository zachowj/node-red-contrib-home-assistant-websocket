import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef } from 'node-red';

import { NodeType, TypedInputTypes } from '../../const';
import { element } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import {
    createCodeEditor,
    destroyCodeEditor,
} from '../../editor/node-red/codeEditor';
import { HassNodeProperties } from '../../editor/types';

interface RenderTemplateEditorNodeProperties extends HassNodeProperties {
    server: string;
    version: number;
    template: string;
    resultsLocation: string;
    resultsLocationType: string;
    templateLocation: string;
    templateLocationType: string;
}

let templateEditor: AceAjax.Editor | undefined;

const RenderTemplateEditor: EditorNodeDef<RenderTemplateEditorNodeProperties> =
    {
        category: NodeCategory.HomeAssistant,
        color: NodeColor.HaBlue,
        inputs: 1,
        outputs: 1,
        icon: 'ha-render-template.svg',
        paletteLabel: () => i18n('api-render-template.node.name'),
        label: function () {
            return this.name || i18n('api-render-template.node.default_name');
        },
        labelStyle: ha.labelStyle,
        defaults: {
            name: { value: '' },
            server: { value: '', type: NodeType.Server, required: true },
            version: { value: getCurrentVersion(NodeType.RenderTemplate) },
            template: { value: '' },
            resultsLocation: { value: 'payload' },
            resultsLocationType: { value: TypedInputTypes.Message },
            templateLocation: { value: '' },
            templateLocationType: { value: TypedInputTypes.None },
        },
        oneditprepare: function () {
            ha.setup(this);

            // NOTE: Copypasta from node-red/nodes/core/template node
            // TODO: How to get jinja syntax highlighting with ace editor?
            // TODO: Add a preview render button for testing (or call render on debounced keyup)
            templateEditor = createCodeEditor(
                'node-input-template-editor',
                element<HTMLInputElement>('node-input-template').value,
            );
        },
        oneditresize: function () {
            templateEditor?.resize();
        },
        oneditcancel: function () {
            destroyCodeEditor(templateEditor);
            templateEditor = undefined;
        },
        oneditsave: function () {
            const newValue = templateEditor?.getValue() ?? '';
            element<HTMLInputElement>('node-input-template').value = newValue;
            destroyCodeEditor(templateEditor);
            templateEditor = undefined;
        },
    };

export default RenderTemplateEditor;
