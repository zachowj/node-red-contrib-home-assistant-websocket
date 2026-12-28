import './HaDialog.js';

import { css, html, LitElement, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';

import {
    type ContextStores,
    type StoreState,
    storeState,
} from '../../utils/context-stores.js';
import { defineElement } from '../../utils/define-element.js';

export type { ContextStores };

/** The texts of the dialog, already translated. */
export interface StorageDialogLabels {
    store: string;
    /** Marks the default store */
    default: string;
    /** Marks a store in use that is gone */
    unavailable: string;
    generalWarning: string;
    resetsWarning: string;
    persistentWarning: string;
    confirmPersistence: string;
    confirmPersistenceHelp: string;
    docs: string;
    save: string;
    cancel: string;
}

/** What `save-store` tells */
export interface StoreChoice {
    store: string;
    persistentAcknowledged: boolean;
}

/**
 * The dialog that picks the context store nodes save their data in. Set
 * `stores` once they are known. It makes no requests: saving is up to the
 * owner, who sets `saving` meanwhile, and `status` when it fails. Save is
 * disabled while no available store is selected, and closes the dialog by
 * itself only when nothing changed.
 *
 * Tag: `<ha-ws-storage-dialog>`
 *
 * @fires save-store - a `StoreChoice`, `{store, persistentAcknowledged}`
 * @fires dialog-close - after it closed
 */
export class HaStorageDialog extends LitElement {
    static override styles = css`
        :host {
            display: contents;
        }

        ha-ws-dialog {
            --dialog-width: 460px;
        }

        [hidden] {
            display: none;
        }

        label {
            display: block;
            margin: 0 0 5px;
        }

        p {
            margin: 0 0 10px;
        }

        select {
            box-sizing: border-box;
            display: block;
            width: 100%;
            height: 34px;
            margin: 0 0 10px;
            padding: 4px 6px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
            background: var(--nrwc-input-background, #fff);
            color: var(--nrwc-text-color, #555);
            font: inherit;
        }

        select:focus {
            border-color: var(--nrwc-focus-ring-color, #5596e6);
            outline: none;
        }

        select:disabled {
            opacity: 0.6;
        }

        input {
            margin: 4px 0 0;
            vertical-align: middle;
        }

        a {
            color: inherit;
            text-decoration: none;
        }

        a:hover,
        a:focus {
            text-decoration: underline;
        }
    `;

    @property() heading = '';

    @property({ attribute: false }) labels?: StorageDialogLabels;

    @property({ attribute: 'docs-url' }) docsUrl = '';

    @property({ attribute: false }) stores?: ContextStores;

    /** A message below the form, such as why a save failed */
    @property() status = '';

    @property({ type: Boolean }) saving = false;

    @property({ type: Boolean, reflect: true }) open = false;

    @state() private _store = '';

    /** What the user made of the checkbox for this store */
    @state() private _checked?: boolean;

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (changed.has('stores')) {
            this._pick(this.stores?.selectedStore ?? '');
        }
    }

    private _pick(store: string): void {
        this._store = store;
        this._checked = undefined;
    }

    private get _state(): StoreState {
        return storeState(this.stores, this._store, this._checked);
    }

    private _onAction(e: CustomEvent<{ action: string }>): void {
        e.stopPropagation();
        if (e.detail.action === 'cancel') this.open = false;
        else this._save();
    }

    private _save(): void {
        const { stores, _store: store } = this;
        // Save is disabled for a store that isn't available
        if (this.saving || !stores) return;
        const { showConfirmation, confirmed } = this._state;
        if (
            store === stores.selectedStore &&
            (!showConfirmation ||
                confirmed === stores.acknowledgedStores.includes(store))
        ) {
            this.open = false;
            return;
        }
        this.dispatchEvent(
            new CustomEvent<StoreChoice>('save-store', {
                detail: { store, persistentAcknowledged: confirmed },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private _renderOption(store: string, note?: string, disabled = false) {
        return html`<option
            value=${store}
            ?disabled=${disabled}
            .selected=${live(store === this._store)}
        >
            ${note ? `${store} (${note})` : store}
        </option>`;
    }

    private _renderOptions() {
        if (!this.stores) return [];
        const { stores, selectedStore, defaultStore } = this.stores;
        const options = stores.map((store) =>
            this._renderOption(
                store,
                store === defaultStore ? this.labels?.default : undefined,
            ),
        );
        return stores.includes(selectedStore)
            ? options
            : [
                  this._renderOption(
                      selectedStore,
                      this.labels?.unavailable,
                      true,
                  ),
                  ...options,
              ];
    }

    override render() {
        const { labels } = this;
        const { warning, showConfirmation, confirmed } = this._state;
        const warnings = {
            general: labels?.generalWarning,
            resets: labels?.resetsWarning,
            persistent: labels?.persistentWarning,
        };
        return html`<ha-ws-dialog
            .heading=${this.heading}
            .buttons=${[
                {
                    action: 'save',
                    label: labels?.save ?? '',
                    disabled: !this.stores?.stores.includes(this._store),
                },
                { action: 'cancel', label: labels?.cancel ?? '' },
            ]}
            .open=${this.open}
            @dialog-action=${this._onAction}
            @dialog-close=${() => (this.open = false)}
        >
            <label for="store">${labels?.store}</label>
            <select
                id="store"
                ?disabled=${!this.stores || this.saving}
                @change=${(e: Event) =>
                    this._pick((e.target as HTMLSelectElement).value)}
            >
                ${this._renderOptions()}
            </select>
            <p class="warning">${warnings[warning]}</p>
            <div ?hidden=${!showConfirmation}>
                <label>
                    <input
                        type="checkbox"
                        .checked=${live(confirmed)}
                        @change=${(e: Event) =>
                            (this._checked = (
                                e.target as HTMLInputElement
                            ).checked)}
                    />
                    ${labels?.confirmPersistence}
                </label>
                <p>${labels?.confirmPersistenceHelp}</p>
            </div>
            <p>
                <a
                    href=${this.docsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    >${labels?.docs}</a
                >
            </p>
            <p role="status">${this.status}</p>
        </ha-ws-dialog>`;
    }
}

defineElement('ha-ws-storage-dialog', HaStorageDialog);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-storage-dialog': HaStorageDialog;
    }
}
