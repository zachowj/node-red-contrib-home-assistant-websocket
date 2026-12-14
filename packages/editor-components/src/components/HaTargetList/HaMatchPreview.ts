import './HaEntityMatches.js';

import { html, LitElement, nothing, PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';

import { getHaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';

/** The kinds of text that are matched against entity ids. */
export type MatchType = 'substring' | 'regex';

/** The ids a substring or regex entry matches; a broken regex matches none. */
function matching(ids: string[], type: MatchType, text: string): string[] {
    if (type === 'substring') return ids.filter((id) => id.includes(text));
    try {
        const regex = new RegExp(text);
        return ids.filter((id) => regex.test(id));
    } catch {
        return [];
    }
}

/**
 * How many of the server's entities `text` matches, opening to list them.
 * Nothing while `text` is empty or the entities haven't arrived. Internal to
 * the components that take a pattern.
 *
 * It renders into light DOM, so it is part of its parent's tree.
 *
 * Tag: `<ha-ws-match-preview>`
 */
export class HaMatchPreview extends LitElement {
    @property({ attribute: 'server-id' }) serverId = '';
    @property({ attribute: 'match-type' }) matchType: MatchType = 'regex';
    @property() text = '';

    /** Sorted; `undefined` until the server's data arrives. */
    @state() private _entityIds?: string[];
    /** The matches are listed only while open: there can be thousands. */
    @state() private _open = false;

    private _unsubscribe?: () => void;

    protected override createRenderRoot() {
        return this;
    }

    override connectedCallback() {
        super.connectedCallback();
        this.style.display = 'block';
        this._subscribe();
    }

    override disconnectedCallback() {
        super.disconnectedCallback();
        this._unsubscribe?.();
        this._unsubscribe = undefined;
    }

    protected override willUpdate(changed: PropertyValues) {
        if (changed.has('serverId') && this.isConnected) this._subscribe();
        // without text there is nothing to have open
        if (this.text === '') this._open = false;
    }

    private _subscribe() {
        this._unsubscribe?.();
        this._unsubscribe = this.serverId
            ? getHaDataSource()?.subscribe(
                  this.serverId,
                  'entities',
                  this._load,
              )
            : undefined;
        this._load();
    }

    private _load = () => {
        const entities = this.serverId
            ? getHaDataSource()?.get(this.serverId, 'entities')
            : undefined;
        const ids = entities && Object.keys(entities).sort();
        // most pushes change states, not which entities there are
        if (ids?.join() !== this._entityIds?.join()) this._entityIds = ids;
    };

    override render() {
        if (this.text === '' || !this._entityIds) return nothing;
        const matches = matching(this._entityIds, this.matchType, this.text);
        return html`<details
            style="margin-top: 3px; font-size: 12px"
            @toggle=${(e: Event) => {
                this._open = (e.target as HTMLDetailsElement).open;
            }}
        >
            <summary style="cursor: pointer">
                ${t('targets.matches', { count: matches.length })}
            </summary>
            ${
                matches.length === 0
                    ? html`<div>${t('targets.noMatches')}</div>`
                    : this._open
                      ? html`<ha-ws-entity-matches
                            server-id=${this.serverId}
                            .ids=${matches}
                        ></ha-ws-entity-matches>`
                      : nothing
            }
        </details>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-match-preview': HaMatchPreview;
    }
}

defineElement('ha-ws-match-preview', HaMatchPreview);
