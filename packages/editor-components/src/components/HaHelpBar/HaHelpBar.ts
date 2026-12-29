import { css, html, LitElement } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';

const SITE =
    'https://zachowj.github.io/node-red-contrib-home-assistant-websocket/';
const DISCUSSIONS =
    'https://github.com/zachowj/node-red-contrib-home-assistant-websocket/discussions';
const DISCORD = 'https://discord.gg/QNdsZgNBnU';

/**
 * The line of links to the documentation, the discussions and Discord at the
 * top of an edit tray. Every link opens in a new tab.
 *
 * `page` is the node's documentation page, as in `node/<page>.html`; without it
 * the link goes to the documentation home.
 *
 * Tag: `<ha-ws-help-bar>`
 */
export class HaHelpBar extends LitElement {
    static override styles = css`
        :host {
            align-items: center;
            border-bottom: 1px dashed var(--nrwc-border-color-strong, #bbbbbb);
            display: flex;
            font-size: 0.9em;
            justify-content: right;
            margin-bottom: 8px;
            padding-bottom: 2px;
        }

        a {
            color: var(--nrwc-text-color-primary, #555);
            cursor: pointer;
            line-height: 10px;
            text-decoration: none;
        }

        a:focus {
            outline: 1px solid var(--nrwc-focus-ring-color, #5596e6);
        }

        span {
            padding: 0 5px;
        }
    `;

    @property() page?: string;

    override render() {
        const link = (href: string, text: string, title = text) =>
            html`<a
                href=${href}
                title=${title}
                target="_blank"
                rel="noopener noreferrer"
                >${text}</a
            >`;
        const documentation = this.page
            ? `${SITE}node/${this.page}.html`
            : SITE;

        return html`<span>${t('helpBar.lookingForHelp')}</span>${link(
                documentation,
                t('helpBar.documentation'),
            )}<span> / </span
            >${link(DISCUSSIONS, t('helpBar.discussions'))}<span> / </span
            >${link(DISCORD, t('helpBar.discord'), 'Discord')}`;
    }
}

defineElement('ha-ws-help-bar', HaHelpBar);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-help-bar': HaHelpBar;
    }
}
