import { css, html } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { mediaIsEditable } from '../../utils/field-schema.js';
import { isPlainObject } from '../../utils/selectors.js';
import { t } from '../../utils/translate.js';
import { formRowStyles } from '../FormRow/form-row-styles.js';
import { FormRow } from '../FormRow/FormRow.js';

const ID = 'media_content_id';
const TYPE = 'media_content_type';

function asObject(value: unknown): Record<string, unknown> {
    return isPlainObject(value) ? value : {};
}

/**
 * A media row for Home Assistant's media selector, in its manual entry form:
 * a content ID box and a content type box. `value` is the object Home
 * Assistant takes as `media`, `{ media_content_id, media_content_type }`.
 * Other keys it holds (`metadata`, `entity_id`) are kept as they are, and an
 * emptied box drops its key. A list or a string is shown read-only, as the
 * boxes can't hold it.
 *
 * Tag: `<ha-ws-media-field>`
 *
 * @fires value-changed - `{value}` on user input only
 */
export class HaMediaField extends FormRow {
    static override styles = [
        formRowStyles,
        css`
            .parts {
                display: flex;
                flex-direction: column;
                gap: 4px;
            }
            input,
            textarea {
                width: 100%;
                box-sizing: border-box;
            }
            textarea {
                resize: vertical;
                font-family: var(
                    --nrwc-font-family-monospace,
                    var(--red-ui-monospace-font, monospace)
                );
            }
            .note {
                font-size: 0.85em;
                opacity: 0.8;
            }
        `,
    ];

    @property() value: unknown = {};
    /** Names each box after the field too, to tell several fields apart. */
    @property({ type: Boolean, attribute: 'label-boxes' }) labelBoxes = false;

    protected override readonly labelFor = 'control';

    private _commit(key: string, text: string) {
        const next = { ...asObject(this.value) };
        if (text === '') delete next[key];
        else next[key] = text;
        this.value = next;
        this.emitValueChanged(next);
    }

    private _box(key: string, label: string, id?: string) {
        const current = asObject(this.value)[key];
        return html`<input
            id=${id ?? key}
            type="text"
            placeholder=${label}
            aria-label=${this.labelBoxes ? `${this.label}: ${label}` : label}
            aria-describedby=${this.describedBy}
            .value=${typeof current === 'string' ? current : ''}
            @input=${(e: Event) =>
                this._commit(key, (e.target as HTMLInputElement).value)}
        />`;
    }

    private _readOnly() {
        return html`<div class="parts">
            <textarea
                id="control"
                readonly
                rows="4"
                aria-describedby=${this.describedBy}
                .value=${JSON.stringify(this.value, null, 2)}
            ></textarea>
            <div class="note">${t('fieldForm.mediaReadOnly')}</div>
        </div>`;
    }

    protected renderControl() {
        if (!mediaIsEditable(this.value)) return this._readOnly();
        return html`<div class="parts">
            ${this._box(ID, t('fieldForm.mediaContentId'), 'control')}
            ${this._box(TYPE, t('fieldForm.mediaContentType'))}
        </div>`;
    }
}

defineElement('ha-ws-media-field', HaMediaField);
