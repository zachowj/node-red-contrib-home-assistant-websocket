import { i18n, i18nPlain } from '../../../editor/i18n';
import {
    type CurrentValues,
    hasExistingValues,
    type ImportedCall,
    type ImportError,
    type ImportSummary,
    parseActionCall,
} from './import-action';

export interface ImportDialogOptions {
    /** What the node holds now, to confirm before replacing it. */
    current: () => CurrentValues;
    schemaFor: Parameters<typeof parseActionCall>[1];
    /** True when the node's data is JSONata that holds an expression. */
    hasJsonata: () => boolean;
    /** Puts the imported values on the node's form. */
    apply: (call: ImportedCall) => void;
}

const element = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Partial<HTMLElementTagNameMap[K]> = {},
    ...children: (Node | string)[]
): HTMLElementTagNameMap[K] => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...children);
    return el;
};

/** The summary as lines of `where: keys`, with none for an empty group. */
export function summaryLines(summary: ImportSummary): [string, string][] {
    const groups: [string, string[]][] = [
        ['targets', summary.targets],
        ['fields', summary.fields],
        ['data', summary.data],
        ['moved', summary.moved],
        ['skipped', summary.skipped],
    ];
    const lines = groups
        .filter(([, keys]) => keys.length > 0)
        .map(([group, keys]): [string, string] => [
            i18n(`ha-action.import.summary.${group}`),
            keys.join(', '),
        ]);
    if (summary.jsonata) {
        lines.push([
            i18n('ha-action.import.summary.data'),
            i18n('ha-action.import.summary.jsonata_kept'),
        ]);
    }
    return lines;
}

const errorText = (error: ImportError) =>
    i18n(`ha-action.import.error.${error}`);

/**
 * Opens the dialog that takes one action step pasted from Home Assistant and
 * fills the node from it. The text is read only from what the user pastes.
 */
export function openImportDialog(options: ImportDialogOptions): void {
    const dialog = element('dialog', { className: 'ha-action-import' });
    dialog.setAttribute('aria-label', i18n('ha-action.import.title'));
    const text = element('textarea', {
        rows: 12,
        spellcheck: false,
        placeholder: i18nPlain('ha-action.import.placeholder'),
    });
    const message = element('p', { className: 'ha-action-import-message' });
    message.setAttribute('role', 'alert');
    const summary = element('dl', { className: 'ha-action-import-summary' });
    const cancel = element('button', {
        type: 'button',
        className: 'red-ui-button',
        textContent: i18n('ha-action.import.cancel'),
    });
    const confirm = element('button', {
        type: 'button',
        className: 'red-ui-button primary',
        textContent: i18n('ha-action.import.import'),
    });
    const buttons = element('div', { className: 'ha-action-import-buttons' });
    buttons.append(cancel, confirm);
    dialog.append(
        element('h3', {}, i18n('ha-action.import.title')),
        element('p', {}, i18n('ha-action.import.help')),
        text,
        message,
        summary,
        buttons,
    );

    const close = () => {
        dialog.close();
        dialog.remove();
    };
    // Node-RED's own shortcuts must not act on what is typed here
    dialog.addEventListener('keydown', (e) => e.stopPropagation());
    dialog.addEventListener('cancel', () => dialog.remove());
    cancel.addEventListener('click', close);

    let pending: ImportedCall | undefined;
    let finished = false;
    const showSummary = (call: ImportedCall) => {
        summary.replaceChildren(
            ...summaryLines(call.summary).flatMap(([label, keys]) => [
                element('dt', {}, label),
                element('dd', {}, keys),
            ]),
        );
    };
    const applyAndFinish = (call: ImportedCall) => {
        options.apply(call);
        text.hidden = true;
        message.textContent = i18n('ha-action.import.done');
        message.className = 'ha-action-import-message';
        showSummary(call);
        cancel.hidden = true;
        confirm.textContent = i18n('ha-action.import.close');
        pending = undefined;
        finished = true;
    };
    text.addEventListener('input', () => {
        pending = undefined;
        message.textContent = '';
        summary.replaceChildren();
        confirm.textContent = i18n('ha-action.import.import');
    });
    confirm.addEventListener('click', () => {
        if (finished) return close();
        if (pending) return applyAndFinish(pending);
        const result = parseActionCall(text.value, options.schemaFor, {
            jsonata: options.hasJsonata(),
        });
        if (!result.ok) {
            message.className = 'ha-action-import-message error';
            message.textContent = errorText(result.error);
            summary.replaceChildren();
            return;
        }
        if (hasExistingValues(options.current())) {
            // asks first, with what would come in
            pending = result.call;
            message.className = 'ha-action-import-message warning';
            message.textContent = i18n('ha-action.import.replace');
            showSummary(result.call);
            confirm.textContent = i18n('ha-action.import.replace_button');
            return;
        }
        applyAndFinish(result.call);
    });

    document.body.append(dialog);
    dialog.showModal();
    text.focus();
}
