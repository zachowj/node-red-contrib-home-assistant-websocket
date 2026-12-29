import { i18n } from '../../editor/i18n';
import { SentenceResponseType } from './const';
import { inputCount } from './editorSave';

export const editorRules = ({
    mode,
    triggerResponseType,
}: {
    mode: string;
    triggerResponseType: string;
}) => ({
    // Also before Done: the Appearance tab's input labels read it
    inputs: { value: String(inputCount(mode)) },
    'node-input-triggerResponse': {
        label: i18n(
            triggerResponseType === SentenceResponseType.Fixed
                ? 'ha-sentence.label.response'
                : 'ha-sentence.label.fallback_response',
        ),
    },
});
