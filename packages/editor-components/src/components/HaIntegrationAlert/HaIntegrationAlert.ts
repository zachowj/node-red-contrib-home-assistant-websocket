import '../HaAlert/HaAlert.js';

import { css, html, LitElement, nothing, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

import { getHaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import {
    COMPANION_RELEASES_URL,
    compareVersion,
} from '../../utils/integration.js';
import { ServerDataController } from '../../utils/server-data.js';
import { t } from '../../utils/translate.js';

const DOCS_URL =
    'https://zachowj.github.io/node-red-contrib-home-assistant-websocket';
const INSTALLATION_URL = `${DOCS_URL}/custom-integration/`;
const DIAGNOSTICS_URL = `${DOCS_URL}/help/diagnostics.html`;

/**
 * A banner that says why a node's use of the Node-RED Companion integration
 * won't work: no entity config or server is selected, the server's Home
 * Assistant hasn't loaded the integration, or its version is too old. Hidden
 * otherwise, without `minVersion`, and while the server has sent no entities,
 * as there is no telling then.
 *
 * `minVersion` is the oldest version the node works with. `serverId` is the
 * node's server, or its entity config's. `entityConfigSelected` is set for a
 * node that gets its server from an entity config, and left `undefined` for
 * one with a server row.
 *
 * Tag: `<ha-ws-integration-alert>`
 */
export class HaIntegrationAlert extends LitElement {
    static override styles = css`
        :host {
            display: block;
        }

        :host([hidden]) {
            display: none;
        }
    `;

    @property({ attribute: 'min-version' }) minVersion?: string;

    @property({ attribute: 'server-id' }) serverId = '';

    @property({ attribute: false }) entityConfigSelected?: boolean;

    constructor() {
        super();
        this.addController(
            new ServerDataController(this, ['integrationVersion', 'entities']),
        );
    }

    protected override willUpdate(changed: PropertyValues): void {
        super.willUpdate(changed);
        this.toggleAttribute('hidden', !this._content());
    }

    override render() {
        const content = this._content();

        return content ? html`<ha-ws-alert>${content}</ha-ws-alert>` : nothing;
    }

    private _content() {
        const { minVersion, entityConfigSelected } = this;
        if (!minVersion) return;
        const serverId = this.serverId === '_ADD_' ? '' : this.serverId;

        if (entityConfigSelected === false) {
            return t('integrationAlert.noEntityConfig');
        }
        if (!serverId) {
            return entityConfigSelected
                ? t('integrationAlert.entityConfigNoServer')
                : t('integrationAlert.noServer');
        }
        const source = getHaDataSource();
        const currentVersion = source?.get(serverId, 'integrationVersion');
        if (!currentVersion) {
            if (!source?.get(serverId, 'entities')) return;
            return html`${t('integrationAlert.notLoaded')}<br />${this._link(
                    INSTALLATION_URL,
                    t('integrationAlert.installationLink'),
                )}
                ·
                ${this._link(
                    DIAGNOSTICS_URL,
                    t('integrationAlert.diagnosticsLink'),
                )}`;
        }
        if (!compareVersion(minVersion, currentVersion)) {
            return html`${t('integrationAlert.outdated', {
                    minVersion,
                    currentVersion,
                })}<br />${this._link(
                    COMPANION_RELEASES_URL,
                    t('common.companionReleases'),
                )}`;
        }
    }

    private _link(url: string, text: string) {
        return html`<a href=${url} target="_blank" rel="noopener noreferrer"
            >${text} ${unsafeHTML(FA_ICONS.externalLink)}</a
        >`;
    }
}

defineElement('ha-ws-integration-alert', HaIntegrationAlert);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-integration-alert': HaIntegrationAlert;
    }
}
