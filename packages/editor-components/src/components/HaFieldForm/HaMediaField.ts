import { css, html } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import { formRowStyles } from '../FormRow/form-row-styles.js';
import { FormRow } from '../FormRow/FormRow.js';

const ID = 'media_content_id';
const TYPE = 'media_content_type';

function asObject(value: unknown): Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
}

/**
 * A media row for Home Assistant's media selector, in its manual entry form:
 * a content ID box and a content type box. `value` is the object Home
 * Assistant takes as `media`, `{ media_content_id, media_content_type }`.
 * Other keys it holds (`metadata`, `entity_id`) are kept as they are, and an
 * emptied box drops its key.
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
            input {
                width: 100%;
                box-sizing: border-box;
            }
        `,
    ];

    @property() value: unknown = {};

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
            aria-label=${label}
            aria-describedby=${this.describedBy}
            .value=${typeof current === 'string' ? current : ''}
            @input=${(e: Event) =>
                this._commit(key, (e.target as HTMLInputElement).value)}
        />`;
    }

    protected renderControl() {
        return html`<div class="parts">
            ${this._box(ID, t('fieldForm.mediaContentId'), 'control')}
            ${this._box(TYPE, t('fieldForm.mediaContentType'))}
        </div>`;
    }
}

defineElement('ha-ws-media-field', HaMediaField);
