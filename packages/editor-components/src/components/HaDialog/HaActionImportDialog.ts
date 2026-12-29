import './HaDialog.js';

import { css, html, LitElement, nothing, type PropertyValues } from 'lit';
import { property, query, state } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import type { DialogButton } from './HaDialog.js';

/** Why a paste was turned down; the dialog words each one. */
export type ActionImportError =
    'empty' | 'invalid' | 'not_one_step' | 'not_a_step' | 'no_action';

/** Where each key of the pasted step went. */
export interface ActionImportSummary {
    /** Target keys filled from `target:`. */
    targets: string[];
    /** Keys that became action fields. */
    fields: string[];
    /** Keys that went to data. */
    data: string[];
    /**
     * Keys put somewhere other than where they were written (the older
     * `entity_id` becomes a target). Shown so the user sees what changed.
     */
    moved: string[];
    /** Keys that were not imported. */
    skipped: string[];
    /** True when the node's JSONata data stays and an import does not apply data. */
    jsonata: boolean;
}

/** A pasted step as read; the dialog only looks at its summary. */
export interface ActionImportCall {
    summary: ActionImportSummary;
}

/** What the owner of the dialog knows: how to read a paste, and its form. */
export interface ActionImportLogic<
    Call extends ActionImportCall = ActionImportCall,
> {
    parse(
        text: string,
    ): { ok: true; call: Call } | { ok: false; error: ActionImportError };
    /** Whether importing would replace work, so that the dialog asks first. */
    replaces(): boolean;
}

/** The texts the dialog shares with its owner's form, already translated. */
export interface ActionImportLabels {
    targets: string;
    data: string;
    close: string;
}

/** The summary as lines of `where: keys`, with none for an empty group. */
function summaryLines(
    summary: ActionImportSummary,
    labels?: ActionImportLabels,
): [string, string][] {
    const groups: [string, string[]][] = [
        [labels?.targets ?? '', summary.targets],
        [t('actionImport.summary.fields'), summary.fields],
        [labels?.data ?? '', summary.data],
        [t('actionImport.summary.moved'), summary.moved],
        [t('actionImport.summary.skipped'), summary.skipped],
    ];
    const lines = groups
        .filter(([, keys]) => keys.length > 0)
        .map(([label, keys]): [string, string] => [label, keys.join(', ')]);
    if (summary.jsonata) {
        lines.push([
            labels?.data ?? '',
            t('actionImport.summary.jsonata_kept'),
        ]);
    }
    return lines;
}

/**
 * The dialog that takes one action step pasted from Home Assistant. Set `logic`,
 * which reads the text, and `labels`. It asks before replacing what is there,
 * fires `action-import` for the owner to put the values on its form, and then
 * shows where each key went. The text is read only from what the user pastes.
 * It starts over each time it opens.
 *
 * Tag: `<ha-ws-action-import-dialog>`
 *
 * @fires action-import - `{call}`, what `logic.parse` read, to be applied
 * @fires dialog-close - after it closed
 */
export class HaActionImportDialog extends LitElement {
    static override styles = css`
        :host {
            display: contents;
        }

        ha-ws-dialog {
            --dialog-width: 612px;
        }

        p {
            margin: 0 0 10px;
        }

        textarea {
            box-sizing: border-box;
            display: inline-block;
            width: 100%;
            margin: 0 0 10px;
            padding: 6px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
            background: var(--nrwc-input-background, #fff);
            color: var(--nrwc-text-color, #555);
            font-family: var(--nrwc-font-family-monospace, monospace);
            font-size: 14px;
            line-height: 20px;
            vertical-align: middle;
            resize: vertical;
        }

        textarea:focus {
            border-color: var(--nrwc-focus-ring-color, #5596e6);
            outline: none;
        }

        textarea::placeholder {
            color: var(--nrwc-text-color-placeholder, #999);
        }

        .error {
            color: var(--nrwc-text-color-error, #ad1625);
        }

        dl {
            margin: 0;
        }

        dt {
            font-weight: bold;
        }

        dd {
            margin: 0 0 4px;
            overflow-wrap: anywhere;
        }
    `;

    @property({ attribute: false }) logic?: ActionImportLogic;

    @property({ attribute: false }) labels?: ActionImportLabels;

    @property({ type: Boolean, reflect: true }) open = false;

    /** A read step that waits for the user to agree to replace */
    @state() private _pending?: ActionImportCall;

    @state() private _done = false;

    @state() private _error?: ActionImportError;

    @state() private _summary?: ActionImportSummary;

    @query('textarea') private readonly _textarea!: HTMLTextAreaElement | null;

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (changed.has('open') && this.open) {
            this._done = false;
            this._reset();
            if (this._textarea) this._textarea.value = '';
        }
    }

    private _reset(): void {
        this._pending = undefined;
        this._error = undefined;
        this._summary = undefined;
    }

    private _onAction(e: CustomEvent<{ action: string }>): void {
        e.stopPropagation();
        if (e.detail.action === 'cancel' || this._done) {
            this.open = false;
            return;
        }
        if (this._pending) {
            this._apply(this._pending);
            return;
        }
        const result = this.logic?.parse(this._textarea?.value ?? '');
        if (!result) return;
        this._reset();
        if (!result.ok) {
            this._error = result.error;
        } else if (this.logic?.replaces()) {
            // asks first, with what would come in
            this._pending = result.call;
            this._summary = result.call.summary;
        } else {
            this._apply(result.call);
        }
    }

    private _apply(call: ActionImportCall): void {
        this.dispatchEvent(
            new CustomEvent<{ call: ActionImportCall }>('action-import', {
                detail: { call },
                bubbles: true,
                composed: true,
            }),
        );
        this._reset();
        this._done = true;
        this._summary = call.summary;
    }

    private get _buttons(): DialogButton[] {
        // the same action throughout, so that the button keeps the focus
        const confirm = (label: string): DialogButton => ({
            action: 'confirm',
            label,
            primary: true,
        });
        if (this._done) return [confirm(this.labels?.close ?? '')];
        return [
            { action: 'cancel', label: t('common.cancel') },
            confirm(
                t(
                    this._pending
                        ? 'actionImport.replace_button'
                        : 'actionImport.import',
                ),
            ),
        ];
    }

    private get _message(): string {
        if (this._error) return t(`actionImport.error.${this._error}`);
        if (this._done) return t('actionImport.done');
        return this._pending ? t('actionImport.replace') : '';
    }

    override render() {
        return html`<ha-ws-dialog
            .heading=${t('actionImport.title')}
            .buttons=${this._buttons}
            .open=${this.open}
            @dialog-action=${this._onAction}
            @dialog-close=${() => (this.open = false)}
        >
            <p>${t('actionImport.help')}</p>
            ${
                this._done
                    ? nothing
                    : html`<textarea
                          rows="12"
                          autofocus
                          spellcheck="false"
                          placeholder=${t('actionImport.placeholder')}
                          @input=${this._reset}
                      ></textarea>`
            }
            <p
                class=${this._error ? 'error' : ''}
                role="alert"
                .textContent=${this._message}
            ></p>
            <dl>
                ${
                    this._summary
                        ? summaryLines(this._summary, this.labels).map(
                              ([label, keys]) =>
                                  html`<dt>${label}</dt>
                                      <dd>${keys}</dd>`,
                          )
                        : nothing
                }
            </dl>
        </ha-ws-dialog>`;
    }
}

defineElement('ha-ws-action-import-dialog', HaActionImportDialog);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-action-import-dialog': HaActionImportDialog;
    }
}
