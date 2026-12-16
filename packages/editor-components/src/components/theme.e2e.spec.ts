import '../styles/nrwc-variables.css';
import './HaAccordion/HaAccordion.js';
import './HaConditionsEditor/HaConditionsEditor.js';
import './NREditableList/NREditableList.js';
import './NRMenu/NRMenu.js';
import './NRSelect/NRSelect.js';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// A dark theme: the editor's form text turns light, while the labels of nodes
// on the canvas stay dark because nodes keep their light fills.
const FORM_TEXT = 'rgb(240, 240, 240)';
const root = document.documentElement;

beforeEach(() => {
    root.style.setProperty('--red-ui-form-text-color', FORM_TEXT);
    root.style.setProperty('--red-ui-node-label-color', 'rgb(25, 25, 25)');
});

afterEach(() => {
    root.removeAttribute('style');
    document.body.innerHTML = '';
});

const color = (el: Element) => getComputedStyle(el).color;

async function mountList() {
    const list = document.createElement('ha-ws-editable-list');
    list.label = 'Entities';
    list.addButtons = [{ label: 'Add entity', createItem: () => '' }];
    document.body.append(list);
    await list.updateComplete;
    return list.shadowRoot!;
}

describe('text colour in a dark theme', () => {
    it("follows the editor's form text on a list's title and add button", async () => {
        const list = await mountList();

        expect(color(list.querySelector('.title')!)).toBe(FORM_TEXT);
        expect(color(list.querySelector('.box > .add')!)).toBe(FORM_TEXT);
    });

    it("follows the editor's form text in the conditions editor", async () => {
        const editor = document.createElement('ha-ws-conditions-editor');
        document.body.append(editor);
        await editor.updateComplete;

        expect(color(editor)).toBe(FORM_TEXT);
        expect(color(editor.shadowRoot!.querySelector('button.btn')!)).toBe(
            FORM_TEXT,
        );
    });

    it.each(['ha-ws-accordion-item', 'ha-ws-select', 'ha-ws-menu'] as const)(
        "follows the editor's form text in %s",
        async (tag) => {
            const el = document.createElement(tag);
            document.body.append(el);
            await el.updateComplete;

            expect(color(el)).toBe(FORM_TEXT);
        },
    );

    it('can still be overridden with --nrwc-text-color', async () => {
        root.style.setProperty('--nrwc-text-color', 'rgb(1, 2, 3)');
        const list = await mountList();

        expect(color(list.querySelector('.title')!)).toBe('rgb(1, 2, 3)');
    });
});
