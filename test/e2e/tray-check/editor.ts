// Editor script of the tray-check node. It imports the whole lib so every
// element is defined; add each new component to the template as it lands.
import '@ha-websocket/editor-components';

import type { EditorRED } from 'node-red';

declare const RED: EditorRED;

interface TrayCheckProperties {
    name: string;
    value: string;
    valueType: string;
}

type ValueElement = HTMLElement & { value: string; type: string };

RED.nodes.registerType<TrayCheckProperties>('tray-check', {
    category: 'e2e',
    color: '#ddd',
    defaults: {
        name: { value: '' },
        value: { value: '' },
        valueType: { value: 'str' },
    },
    inputs: 1,
    outputs: 1,
    label: function () {
        return this.name || 'tray check';
    },
    oneditprepare: function () {
        const input = document.getElementById(
            'tray-check-input',
        ) as ValueElement;
        // Recorded for the spec: was the element already upgraded here?
        const ctor = customElements.get('ha-ws-typed-input');
        input.dataset.upgradedOnPrepare = String(
            !!ctor && input instanceof ctor && !!input.shadowRoot,
        );
        input.type = this.valueType;
        input.value = this.value;
    },
    oneditsave: function () {
        const input = document.getElementById(
            'tray-check-input',
        ) as ValueElement;
        this.value = input.value;
        this.valueType = input.type;
    },
});
