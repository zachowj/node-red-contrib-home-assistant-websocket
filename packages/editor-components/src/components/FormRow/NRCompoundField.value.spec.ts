// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { NRCompoundField } from './NRCompoundField.js';

class Child extends HTMLElement {
    label = '';
}
customElements.define('test-labelled', Child);

async function mount(children: string, label = 'Results') {
    const row = document.createElement(
        'ha-ws-compound-field',
    ) as NRCompoundField;
    row.label = label;
    row.innerHTML = children;
    document.body.append(row);
    await row.updateComplete;
    return row;
}

const child = (row: Element, index = 0) => row.children[index] as Child;

describe('ha-ws-compound-field label', () => {
    beforeAll(async () => {
        await import('./NRCompoundField.js');
    });

    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('names a child that has no label of its own', async () => {
        const row = await mount('<test-labelled></test-labelled>');

        expect(child(row).label).toBe('Results');
    });

    it('follows a label set or changed later, as a translation is', async () => {
        const row = await mount('<test-labelled></test-labelled>', '');

        row.setAttribute('label', 'Data');
        await row.updateComplete;
        expect(child(row).label).toBe('Data');

        row.label = 'Parameters';
        await row.updateComplete;
        expect(child(row).label).toBe('Parameters');
    });

    it('leaves a child its own label', async () => {
        const row = await mount(
            '<test-labelled></test-labelled><test-labelled></test-labelled>',
        );
        child(row, 1).label = 'Units';

        row.label = 'For';
        await row.updateComplete;

        expect(child(row, 0).label).toBe('For');
        expect(child(row, 1).label).toBe('Units');
    });

    it('gives a child without a `label` property none', async () => {
        const row = await mount('<select></select>');

        expect('label' in row.children[0]).toBe(false);
    });

    it('names a child added later', async () => {
        const row = await mount('');

        row.append(document.createElement('test-labelled'));
        await new Promise((resolve) => setTimeout(resolve));

        expect(child(row).label).toBe('Results');
    });
});
