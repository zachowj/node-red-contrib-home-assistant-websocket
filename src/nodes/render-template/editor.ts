import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorRED } from 'node-red';

import { NodeType, TypedInputTypes } from '../../const';
import { element } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties } from '../../editor/types';

declare const RED: EditorRED;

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
        paletteLabel: 'render template',
        label: function () {
            return this.name || 'template';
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
            haServer.init(this, '#node-input-server');

            const $inputTemplate = $('#node-input-template');

            const templateRow = element<NRCompoundField>(
                'render-template-template-location',
            );
            templateRow.label = i18n('api-render-template.label.template');
            const templateLocation = element<NRTypedInput>(
                'node-input-templateLocation',
            );
            templateLocation.types = [
                TypedInputTypes.Message,
                TypedInputTypes.Flow,
                TypedInputTypes.Global,
                {
                    value: TypedInputTypes.None,
                    label: 'none',
                    hasValue: false,
                },
            ];
            templateLocation.label = templateRow.label;

            const resultsRow = element<NRCompoundField>(
                'render-template-results-location',
            );
            resultsRow.label = i18n('api-render-template.label.results');
            const resultsLocation = element<NRTypedInput>(
                'node-input-resultsLocation',
            );
            resultsLocation.types = [
                TypedInputTypes.Message,
                TypedInputTypes.Flow,
                TypedInputTypes.Global,
            ];
            resultsLocation.label = resultsRow.label;

            // NOTE: Copypasta from node-red/nodes/core/template node
            // TODO: How to get jinja syntax highlighting with ace editor?
            // TODO: Add a preview render button for testing (or call render on debounced keyup)
            templateEditor = RED.editor.createEditor({
                id: 'node-input-template-editor',
                mode: 'ace/mode/text',
                value: $inputTemplate.val() as string,
            });

            insertSocialBar('render-template');
        },
        oneditresize: function () {
            // every row but the editor's, lib rows included
            const $rows = $('#dialog-form>:visible:not(.node-text-editor-row)');
            const $editorRow = $('#dialog-form>div.node-text-editor-row');
            const $textEditor = $('.node-text-editor');
            const $dialogForm = $('#dialog-form');

            let height = $dialogForm.height() ?? 0;
            for (let i = 0; i < $rows.length; i++) {
                const outerHeight = $($rows[i]).outerHeight(true);
                if (typeof outerHeight === 'number') {
                    height -= outerHeight;
                }
            }
            height -=
                parseInt($editorRow.css('marginTop')) +
                parseInt($editorRow.css('marginBottom'));

            $textEditor.css('height', `${height}px`);
            templateEditor?.resize();
        },
        oneditcancel: function () {
            templateEditor?.destroy();
            templateEditor = undefined;
        },
        oneditsave: function () {
            const newValue = templateEditor?.getValue() ?? '';
            $('#node-input-template').val(newValue);
            templateEditor?.destroy();
            templateEditor = undefined;
        },
    };

export default RenderTemplateEditor;
