import { css, html, LitElement, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';

import { defineElement } from '../../utils/define-element.js';

export interface ServerStatusItem {
    id: string;
    name: string;
    /** Whether the user disabled it */
    disabled?: boolean;
    /** What the server told last; none until it is deployed */
    connection?: {
        state: 'connected' | 'starting' | 'disconnected';
        haVersion?: string;
        /** Of the custom integration; none when it isn't installed or known */
        integrationVersion?: string;
    };
}

/** The texts of an `HaServerStatusList`, already translated. */
export interface ServerStatusLabels {
    /** Said when there is no server */
    none: string;
    notDeployed: string;
    disabled: string;
    connected: string;
    starting: string;
    disconnected: string;
    /** Before the Home Assistant version */
    homeAssistant: string;
    /** Before the custom integration's version */
    integration: string;
    /** In place of that version */
    notInstalled: string;
}

/**
 * A block per server with its name, the state of its connection and the
 * versions of Home Assistant and the custom integration, in the order given.
 *
 * Tag: `<ha-ws-server-status-list>`
 *
 * @fires config-edit - `{id}` when a block is pressed
 */
export class HaServerStatusList extends LitElement {
    static override styles = css`
        :host {
            display: block;
            color: var(--nrwc-text-color, #555);
            font-family: var(
                --nrwc-font-family,
                'Helvetica Neue',
                Arial,
                Helvetica,
                sans-serif
            );
            font-size: 12px;
        }

        ul {
            margin: 0;
            padding: 0;
            list-style: none;
        }

        p {
            margin: 0;
            padding: 12px 10px;
            color: var(--nrwc-text-color-secondary, #888);
            text-align: center;
        }

        li + li {
            border-top: 1px solid var(--nrwc-border-color-subtle, #ddd);
        }

        button {
            display: block;
            box-sizing: border-box;
            width: 100%;
            margin: 0;
            padding: 6px 10px;
            border: 0;
            background: none;
            color: inherit;
            cursor: pointer;
            font: inherit;
            line-height: 18px;
            text-align: start;
        }

        button:hover {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        button:focus-visible {
            outline: 2px solid var(--nrwc-focus-ring-color, #5596e6);
            outline-offset: -2px;
        }

        .head {
            display: flex;
            gap: 8px;
        }

        .name {
            flex: 1;
            min-width: 0;
            overflow: hidden;
            font-weight: bold;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .state {
            flex: none;
        }

        /* The dot; the word beside it says the same */
        .state::before {
            display: inline-block;
            width: 8px;
            height: 8px;
            margin-inline-end: 5px;
            border-radius: 50%;
            background: var(--nrwc-text-color-secondary, #888);
            content: '';
        }

        .state.connected::before {
            background: var(--nrwc-color-success, #3a3);
        }

        .state.starting::before {
            background: var(--nrwc-color-warning, #cab200);
        }

        .state.disconnected::before {
            background: var(--nrwc-text-color-error, #ad1625);
        }

        .version {
            display: block;
            color: var(--nrwc-text-color-secondary, #888);
        }
    `;

    @property({ attribute: false }) items: readonly ServerStatusItem[] = [];

    @property({ attribute: false }) labels?: ServerStatusLabels;

    private _edit(id: string): void {
        this.dispatchEvent(
            new CustomEvent<{ id: string }>('config-edit', {
                detail: { id },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private _renderVersion(label: string | undefined, version: string) {
        return html`<span class="version">${label} ${version}</span>`;
    }

    private _renderServer(item: ServerStatusItem) {
        const { labels } = this;
        const { id, name, disabled } = item;
        // What a disabled server told last no longer holds
        const connection = disabled ? undefined : item.connection;
        const state = disabled ? 'disabled' : connection?.state;
        // Only a connected server knows that there is no integration
        const integration =
            connection?.integrationVersion ??
            (state === 'connected' ? labels?.notInstalled : undefined);
        return html`<li>
            <button type="button" @click=${() => this._edit(id)}>
                <span class="head">
                    <span class="name" title=${name}>${name}</span>
                    <span class="state ${state ?? ''}"
                        >${state ? labels?.[state] : labels?.notDeployed}</span
                    >
                </span>
                ${
                    connection?.haVersion
                        ? this._renderVersion(
                              labels?.homeAssistant,
                              connection.haVersion,
                          )
                        : nothing
                }
                ${
                    integration === undefined
                        ? nothing
                        : this._renderVersion(labels?.integration, integration)
                }
            </button>
        </li>`;
    }

    override render() {
        if (!this.items.length) return html`<p>${this.labels?.none}</p>`;
        return html`<ul>
            ${repeat(
                this.items,
                ({ id }) => id,
                (item) => this._renderServer(item),
            )}
        </ul>`;
    }
}

defineElement('ha-ws-server-status-list', HaServerStatusList);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-server-status-list': HaServerStatusList;
    }
}
