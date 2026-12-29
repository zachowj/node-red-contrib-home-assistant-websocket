import '../HaAlert/HaAlert.js';
import '../NRSelect/NRSelect.js';

import { css, html, PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';

import { getHaDataSource, type HaTag } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import { ServerDataController } from '../../utils/server-data.js';
import { t } from '../../utils/translate.js';
import { dialogButtonStylesFor } from '../HaDialog/dialog-button-styles.js';
import {
    NREditableList,
    type RenderItem,
} from '../NREditableList/NREditableList.js';
import { NRRequiredList } from '../NREditableList/NRRequiredList.js';
import type { NRSelectItem } from '../NRSelect/NRSelect.js';

const nameOf = (tag: HaTag) => tag.name || tag.id;

/**
 * A list of Home Assistant tags: an `ha-ws-editable-list` with a picker per
 * row, a refresh button beside the label and, above, an alert while the server
 * has no tags. `value` is the tag ids as picked.
 *
 * The tags are loaded when it gets a server (`server-id`), and again when that
 * changes; the button has Home Assistant read them again. `all-value` is the
 * value of the "all tags" option, which a new row takes. With `required`, it
 * shows the error while no row is non-blank.
 *
 * Fires `change` `{value}` with the new array, on user input only.
 *
 * Tag: `<ha-ws-tag-list>`
 */
export class HaTagList extends NRRequiredList {
    static override styles = [
        NREditableList.styles,
        // not the list's own add and remove buttons
        dialogButtonStylesFor(css`.refresh`),
        css`
            /* like Node-RED's .red-ui-button, which can't reach in here */
            .refresh {
                height: 34px;
                margin: 0 0 4px auto;
                padding: 0 10px;
                font-family: inherit;
                font-size: 13px;
                line-height: 32px;
                white-space: nowrap;
            }

            .refresh:focus-visible {
                outline: 1px solid var(--nrwc-dialog-button-focus-ring, #5596e6);
                outline-offset: 1px;
            }
        `,
    ];

    @property({ attribute: 'all-value' }) allValue = '';

    constructor() {
        super();
        this.addController(new ServerDataController(this, ['tags']));
        this.createItem = () => this.allValue;
    }

    override renderItem: RenderItem<string> = (value, _index, update) =>
        html`<ha-ws-select
            label=${t('tagList.tag')}
            .items=${this._options()}
            .value=${value}
            @value-changed=${(event: CustomEvent<{ value: string }>) =>
                update(event.detail.value)}
        ></ha-ws-select>`;

    protected override willUpdate(changed: PropertyValues) {
        super.willUpdate(changed);
        if (changed.has('serverId')) this._load();
    }

    private _load(options?: { update: boolean }) {
        if (!this.serverId) return;
        getHaDataSource()?.load(this.serverId, 'tags', options);
    }

    /** `undefined` until the server has answered. */
    private get _tags(): HaTag[] | undefined {
        return getHaDataSource()?.get(this.serverId, 'tags');
    }

    private _options(): NRSelectItem[] {
        const tags = [...(this._tags ?? [])].sort((a, b) =>
            nameOf(a).localeCompare(nameOf(b)),
        );
        return [
            { value: this.allValue, label: t('tagList.allTags') },
            ...tags.map((tag) => ({ value: tag.id, label: nameOf(tag) })),
        ];
    }

    protected override renderHeader() {
        return html`<button
            type="button"
            class="refresh"
            title=${t('tagList.refreshTitle')}
            aria-label=${t('tagList.refreshTitle')}
            @click=${() => this._load({ update: true })}
        >
            ${unsafeSVG(FA_ICONS.refresh)}
            <span>${t('tagList.refresh')}</span>
        </button>`;
    }

    override render() {
        return html`<ha-ws-alert ?hidden=${this._tags?.length !== 0}
                >${t('tagList.noTags')}</ha-ws-alert
            >${super.render()}`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-tag-list': HaTagList;
    }
}

defineElement('ha-ws-tag-list', HaTagList);
