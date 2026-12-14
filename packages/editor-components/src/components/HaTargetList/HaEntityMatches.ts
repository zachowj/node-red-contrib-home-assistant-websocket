import '../NRListbox/NRListbox.js';

import { css, html, LitElement, PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';

import { getHaDataSource, type HaDataKind } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import { entityItems } from '../HaSelector/HaEntitySelector.js';
import {
    type HaSelectorItem,
    sameItems,
} from '../HaSelector/HaRegistrySelector.js';

const KINDS: readonly HaDataKind[] = ['entities', 'entityRegistry', 'icons'];

/**
 * The entities in `ids`, listed as the entity picker lists its results, to look
 * through only. Internal to `ha-ws-target-list`, which adds it while a preview
 * is open.
 *
 * Tag: `<ha-ws-entity-matches>`
 */
export class HaEntityMatches extends LitElement {
    @property({ attribute: 'server-id' }) serverId = '';
    @property({ attribute: false }) ids: readonly string[] = [];

    @state() private _items: HaSelectorItem[] = [];

    private _unsubscribers: Array<() => void> = [];

    static styles = css`
        :host {
            display: block;
            margin-top: 3px;
            overflow: hidden;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
            font-size: var(--nrwc-font-size, 14px);
        }

        /* the icons and the id, as HaRegistrySelector shows them */
        ha-ws-listbox .nrwc-option .nrwc-icon {
            width: 24px;
            margin-inline-end: 12px;
            color: var(
                --nrwc-text-color-placeholder,
                var(--red-ui-secondary-text-color, #888)
            );
        }

        ha-ws-listbox .nrwc-option .nrwc-icon svg.ha-icon {
            width: 24px;
            height: 24px;
            fill: currentcolor;
        }

        :host(:not([data-names-below])) ha-ws-listbox .nrwc-description {
            font-family: var(
                --nrwc-font-family-monospace,
                var(--red-ui-monospace-font, monospace)
            );
        }
    `;

    override connectedCallback() {
        super.connectedCallback();
        this._subscribe();
    }

    override disconnectedCallback() {
        super.disconnectedCallback();
        this._unsubscribe();
    }

    protected override willUpdate(changed: PropertyValues) {
        if (changed.has('serverId') && this.isConnected) this._subscribe();
        else if (changed.has('ids')) this._load();
    }

    private _subscribe() {
        this._unsubscribe();
        const source = getHaDataSource();
        if (source && this.serverId) {
            this._unsubscribers = KINDS.map((kind) =>
                source.subscribe(this.serverId, kind, this._load),
            );
        }
        this._load();
    }

    private _unsubscribe() {
        this._unsubscribers.forEach((unsubscribe) => unsubscribe());
        this._unsubscribers = [];
    }

    private _load = () => {
        const source = getHaDataSource();
        const all =
            source && this.serverId
                ? entityItems(source, this.serverId)
                : undefined;
        this.toggleAttribute(
            'data-names-below',
            source?.displayMode(this.serverId, 'entity') === 'id',
        );
        const ids = new Set(this.ids);
        const items = (all ?? [])
            .filter((item) => ids.has(item.value))
            .sort((a, b) => a.label.localeCompare(b.label));
        // most pushes change states, not what is listed here
        if (!sameItems(items, this._items)) this._items = items;
    };

    override render() {
        return html`<ha-ws-listbox
            readonly
            two-line
            row-height="40"
            style="--nrwc-listbox-height: 200px"
            label=${t('targets.matches', { count: this._items.length })}
            .items=${this._items}
        ></ha-ws-listbox>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-entity-matches': HaEntityMatches;
    }
}

defineElement('ha-ws-entity-matches', HaEntityMatches);
