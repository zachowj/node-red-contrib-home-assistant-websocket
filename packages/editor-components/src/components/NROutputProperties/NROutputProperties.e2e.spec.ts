import './NROutputProperties.js';

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type {
    NROutputProperties,
    OutputProperty,
} from './NROutputProperties.js';

installRedTranslate();

const SAMPLE: OutputProperty[] = [
    {
        property: 'first',
        propertyType: 'msg',
        value: 'one',
        valueType: 'str',
    },
    {
        property: 'second',
        propertyType: 'flow',
        value: '2',
        valueType: 'num',
    },
];

afterEach(() => {
    document.body.innerHTML = '';
});

const list = (el: NROutputProperties) =>
    el.shadowRoot!.querySelector('ha-ws-editable-list')!;

const rows = (el: NROutputProperties) => [
    ...list(el).shadowRoot!.querySelectorAll<HTMLElement>('.row'),
];

/** The text each typed input of a row shows. */
const shown = (row: HTMLElement) =>
    [...row.querySelectorAll('ha-ws-typed-input')].map((input) => {
        const root = input.shadowRoot!;
        const combobox = root.querySelector('ha-ws-combobox');
        return (combobox?.shadowRoot ?? root).querySelector('input')!.value;
    });

async function mount(): Promise<NROutputProperties> {
    const el = document.createElement('ha-ws-output-properties');
    el.value = structuredClone(SAMPLE);
    document.body.append(el);
    await el.updateComplete;
    return el;
}

describe('ha-ws-output-properties', () => {
    it('moves a row with Alt+Down on its handle, controls and all', async () => {
        const el = await mount();
        const events: OutputProperty[][] = [];
        el.addEventListener('change', (e) =>
            events.push((e as CustomEvent).detail.value),
        );

        rows(el)[0].querySelector<HTMLElement>('.handle')!.focus();
        await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');

        await expect
            .poll(() => rows(el).map(shown))
            .toEqual([
                ['second', '2'],
                ['first', 'one'],
            ]);
        expect(el.value).toEqual([SAMPLE[1], SAMPLE[0]]);
        expect(events).toEqual([el.value]);
    });

    it('keeps the value wider than the property', async () => {
        const el = await mount();

        const [name, value] = rows(el)[0].querySelectorAll('ha-ws-typed-input');

        await expect
            .poll(() => value.getBoundingClientRect().width)
            .toBeGreaterThan(name.getBoundingClientRect().width);
    });
});
