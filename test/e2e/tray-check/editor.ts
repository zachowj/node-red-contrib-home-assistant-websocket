// Editor script of the tray-check node. It imports the whole lib so every
// element is defined; add each new component to the template as it lands.
import '@ha-websocket/editor-components';

import type { EditorRED } from 'node-red';

import { showRowsWhen } from '../../../src/editor/node-red/fields';

declare const RED: EditorRED;

interface TrayCheckProperties {
    name: string;
    value: string;
    valueType: string;
}

type ValueElement = HTMLElement & { value: string; type: string };

const valueInput = () =>
    document.getElementById('tray-check-input') as ValueElement;

const isUpgraded = (element: Element) => {
    const ctor = customElements.get(element.localName);
    return !!ctor && element instanceof ctor && !!element.shadowRoot;
};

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
        const input = valueInput();
        // Recorded for the spec: were the elements already upgraded here?
        for (const element of [
            input,
            ...Array.from(
                document.querySelectorAll('#tray-check-elements > *'),
            ),
        ]) {
            element.setAttribute(
                'data-upgraded-on-prepare',
                String(isUpgraded(element)),
            );
        }
        for (const [id, label] of [
            ['tray-check-text', 'Topic'],
            ['tray-check-checkbox', 'Output initially'],
            ['tray-check-compound', 'For'],
        ]) {
            (
                document.getElementById(id) as HTMLElement & {
                    label: string;
                }
            ).label = label;
        }
        showRowsWhen(
            '.tray-check-shown',
            '#tray-check-show',
            (checked) => checked === true,
        );
        input.type = this.valueType;
        input.value = this.value;
    },
    oneditsave: function () {
        const input = valueInput();
        this.value = input.value;
        this.valueType = input.type;
    },
});
