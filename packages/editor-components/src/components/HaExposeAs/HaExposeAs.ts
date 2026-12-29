import { LitElement, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';

import { getHaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { ServerDataController } from '../../utils/server-data.js';

/**
 * A node's "Expose as" row: its label and the input Node-RED fills with the
 * switch entity configs, both written inside the element, in light DOM, so that
 * Node-RED finds, binds and translates them.
 *
 * With `requiresIntegration` the row shows only while the Home Assistant of
 * `serverId` has the Node-RED Companion integration loaded, for a node that has
 * no `<ha-ws-integration-alert>` to say it is missing. A rule that hides the
 * row for another reason goes on an element around it.
 *
 * Tag: `<ha-ws-expose-as>`
 */
export class HaExposeAs extends LitElement {
    @property({ attribute: 'server-id' }) serverId = '';

    @property({ attribute: 'requires-integration', type: Boolean })
    requiresIntegration = false;

    constructor() {
        super();
        this.addController(
            new ServerDataController(this, ['integrationVersion']),
        );
    }

    protected override createRenderRoot() {
        return this;
    }

    protected override updated(changed: PropertyValues): void {
        super.updated(changed);
        const hidden =
            this.requiresIntegration &&
            !getHaDataSource()?.get(this.serverId, 'integrationVersion');
        // not `hidden`, which a `display` rule of the row's classes beats
        this.style.display = hidden ? 'none' : '';
    }
}

defineElement('ha-ws-expose-as', HaExposeAs);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-expose-as': HaExposeAs;
    }
}
