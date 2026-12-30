// @vitest-environment jsdom
import './HaActionConvert.js';
import './HaActionForm.js';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setHaDataSource } from '../../data/ha-data-source.js';
import { actionLogic } from '../../test-helpers/action-form.js';
import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import type { HaActionImportDialog } from '../HaDialog/HaActionImportDialog.js';
import type { ActionFormLogic, HaActionForm } from './HaActionForm.js';

// jsdom has no modal dialogs
HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
};
HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
};

let source: ReturnType<typeof installFakeHaDataSource>;

beforeEach(() => {
    source = installFakeHaDataSource();
    source.set('one', 'services', {
        light: { turn_on: { description: 'Turns a light on' } },
    });
});

afterEach(() => {
    document.body.innerHTML = '';
    setHaDataSource(undefined);
});

interface Setup {
    action?: string;
    data?: string;
    dataType?: string;
    altTags?: boolean;
    merge?: string;
    entity?: string[];
    logic?: ActionFormLogic;
}

/** The form with stand-ins for the light-DOM controls Node-RED fills. */
async function mount({
    action = 'light.turn_on',
    data = '',
    dataType = 'jsonata',
    altTags = false,
    merge = '',
    entity = [],
    logic = actionLogic(),
}: Setup = {}) {
    const form = document.createElement('ha-ws-action-form');
    form.innerHTML = `
        <details>
            <div data-action-data></div>
            <ha-ws-action-convert hidden></ha-ws-action-convert>
            <input type="checkbox" data-action-alt-tags />
            <input data-action-merge-context />
        </details>`;
    const child = <T>(selector: string) =>
        form.querySelector(selector) as unknown as T;
    const dataInput = child<HTMLElement & { value: string; type: string }>(
        '[data-action-data]',
    );
    dataInput.value = data;
    dataInput.type = dataType;
    child<HTMLInputElement>('[data-action-alt-tags]').checked = altTags;
    child<HTMLInputElement>('[data-action-merge-context]').value = merge;
    form.logic = logic;
    form.value = { action, targets: { entity }, fields: {} };
    form.serverId = 'one';
    const changes = vi.fn();
    form.addEventListener('change', (e) => {
        if (e instanceof CustomEvent) changes(e.detail.value);
    });
    document.body.append(form);
    await form.updateComplete;
    return { form, changes, data: dataInput, child };
}

const part = <T extends HTMLElement = HTMLElement>(
    form: HaActionForm,
    selector: string,
) => form.shadowRoot!.querySelector<T>(selector)!;

const convert = (form: HaActionForm) =>
    form.querySelector('ha-ws-action-convert')!;

const pick = async (form: HaActionForm, value: string) => {
    part(form, '#ha-action').dispatchEvent(
        new CustomEvent('value-changed', { detail: { value } }),
    );
    await form.updateComplete;
};

describe('ha-ws-action-form', () => {
    it('gives its value back, targets without blanks or repeats, and says nothing', async () => {
        const { form, changes } = await mount({
            entity: ['light.hall', '', 'light.hall'],
        });
        expect(form.value).toEqual({
            action: 'light.turn_on',
            targets: {
                entity: ['light.hall'],
                device: [],
                area: [],
                floor: [],
                label: [],
            },
            fields: {},
        });
        expect(changes).not.toHaveBeenCalled();
    });

    it('labels the picker and the targets, and passes its server down', async () => {
        const { form } = await mount();
        form.label = 'Action';
        form.targetsLabel = 'Targets';
        await form.updateComplete;
        for (const [selector, label] of [
            ['#ha-action', 'Action'],
            ['#target-list', 'Targets'],
        ]) {
            const el = part<HTMLElement & { label: string; serverId: string }>(
                form,
                selector,
            );
            expect([el.label, el.serverId]).toEqual([label, 'one']);
        }
    });

    it('fires change with its value when the user picks an action', async () => {
        const { form, changes } = await mount();
        await pick(form, 'homeassistant.restart');
        expect(form.value.action).toBe('homeassistant.restart');
        expect(changes).toHaveBeenLastCalledWith(form.value);
        expect(part(form, '#action-fields').hidden).toBe(true);
    });

    it('keeps the target row while there were targets at the pick', async () => {
        const row = (form: HaActionForm) => part(form, '.targets');
        const held = await mount({ entity: ['light.hall'] });
        await pick(held.form, 'homeassistant.restart');
        expect(row(held.form).hidden).toBe(false);

        const none = await mount();
        await pick(none.form, 'homeassistant.restart');
        expect(row(none.form).hidden).toBe(true);
    });

    it.each([
        ['nothing', {}, false],
        ['Data', { data: 'payload' }, true],
        ['a merge context', { merge: 'options' }, true],
        ['alternate tags alone', { altTags: true }, false],
    ])('opens the details for a node with %s', async (_, setup, open) => {
        const { child } = await mount(setup);
        expect(child<HTMLDetailsElement>('details').open).toBe(open);
    });

    it('offers the alternate tags and the conversion as Data changes', async () => {
        const { form, data, child } = await mount();
        const tags = child<HTMLElement>('[data-action-alt-tags]');
        expect(tags.style.display).toBe('none');
        expect(convert(form).hidden).toBe(true);

        data.type = 'json';
        data.value = '{}';
        data.dispatchEvent(new Event('change', { bubbles: true }));
        expect(tags.style.display).toBe('');
        expect(convert(form).hidden).toBe(false);
        expect(convert(form).disabled).toBe(true);
        expect(convert(form).reason).toBe('nothing');
    });

    it('converts Data into fields when the button is pressed', async () => {
        const { form, changes, data, child } = await mount({
            data: '{"brightness": 5}',
        });
        await convert(form).updateComplete;
        convert(form).shadowRoot!.querySelector('button')!.click();
        expect(data.value).toBe('');
        expect(form.value.fields).toEqual({
            brightness: { type: 'value', value: 5 },
        });
        expect(changes).toHaveBeenCalledOnce();
        expect(convert(form).hidden).toBe(true);
        expect(child<HTMLDetailsElement>('details').open).toBe(false);
    });

    it('keeps the details open while Data holds what was not converted', async () => {
        const { form, data, child } = await mount({
            data: '{"brightness": 5, "other": 1}',
            logic: actionLogic({
                convert: () => ({ ok: true, fields: {}, data: '{"other": 1}' }),
            }),
        });
        await convert(form).updateComplete;
        convert(form).shadowRoot!.querySelector('button')!.click();
        expect(data.value).toContain('other');
        expect(child<HTMLDetailsElement>('details').open).toBe(true);
    });

    it('puts an imported step on the form, its data as JSON', async () => {
        const { form, data } = await mount({ action: '' });
        part(form, '#ha-action-import').click();
        const dialog = document.querySelector<HaActionImportDialog>(
            'ha-ws-action-import-dialog',
        )!;
        const parsed = dialog.logic!.parse('light.turn_on');
        expect(parsed.ok).toBe(true);
        dialog.dispatchEvent(
            new CustomEvent('action-import', {
                detail: { call: parsed.ok && parsed.call },
            }),
        );
        expect(form.value.action).toBe('light.turn_on');
        expect(form.value.targets.entity).toEqual(['light.hall']);
        expect([data.type, data.value]).toEqual([
            'json',
            '{\n  "effect": "x"\n}',
        ]);
    });

    it('flags a broken expression', async () => {
        const { form } = await mount();
        const fields = part(form, '#action-fields');
        for (const [kind, flagged] of [
            ['expression', true],
            ['required', false],
        ]) {
            fields.dispatchEvent(
                new CustomEvent('validity-change', {
                    detail: { problems: [{ kind }] },
                }),
            );
            await form.updateComplete;
            expect(fields.classList.contains('input-error')).toBe(flagged);
        }
    });

    it('shows the description, then its translation and the documentation link', async () => {
        source.setDocumentationUrl(
            'one',
            'light',
            'https://example.test/light',
        );
        let translated: (text: string) => void = () => {};
        const { form } = await mount({
            logic: actionLogic({
                description: () =>
                    new Promise((resolve) => (translated = resolve)),
            }),
        });
        const description = part(form, '#ha-action-description');
        expect(description.textContent).toBe('Turns a light on');
        translated('Schaltet ein Licht ein');
        await vi.waitFor(() =>
            expect(description.textContent).toBe('Schaltet ein Licht ein'),
        );
        const docs = part<HTMLAnchorElement>(form, '#ha-action-docs');
        expect(docs.hidden).toBe(false);
        expect(docs.href).toBe('https://example.test/light');

        await pick(form, '');
        expect(part(form, '#ha-action-info').hidden).toBe(true);
    });

    it('follows its server, and watches none once removed', async () => {
        const { form } = await mount();
        const description = () =>
            part(form, '#ha-action-description').textContent;
        source.set('two', 'services', {
            light: { turn_on: { description: 'The other one' } },
        });
        expect(source.listenerCount('one', 'services')).toBeGreaterThan(0);

        form.serverId = 'two';
        await form.updateComplete;
        expect(description()).toBe('The other one');

        // the push says the action is gone
        source.set('two', 'services', {});
        await form.updateComplete;
        expect(description()).toBe('');

        const watched = source.listenerCount('two', 'floors');
        form.remove();
        expect(source.listenerCount('two', 'floors')).toBeLessThan(watched);
    });

    it('renders empty and ignores its controls without rules', async () => {
        const form = document.createElement('ha-ws-action-form');
        const changes = vi.fn();
        form.addEventListener('change', changes);
        document.body.append(form);
        await form.updateComplete;
        expect(part(form, '#action-fields').hidden).toBe(true);

        await pick(form, 'light.turn_on');
        expect(form.value.action).toBe('');
        expect(changes).not.toHaveBeenCalled();

        part(form, '#action-fields').dispatchEvent(
            new CustomEvent('change', { detail: { value: {} } }),
        );
        form.dispatchEvent(new CustomEvent('action-convert'));
        expect(part(form, '.targets').hidden).toBe(true);
    });

    it('reads no Data or tags from a form without those controls', async () => {
        const view = vi.fn(actionLogic().view);
        const form = document.createElement('ha-ws-action-form');
        form.logic = actionLogic({ view });
        form.value = { action: '', targets: {}, fields: {} };
        document.body.append(form);
        await form.updateComplete;

        expect(view).toHaveBeenLastCalledWith(
            expect.objectContaining({
                data: '',
                dataType: '',
                altTags: false,
                services: {},
            }),
        );
    });

    it('holds no action once the picker is cleared', async () => {
        const { form } = await mount();
        part(form, '#ha-action').dispatchEvent(
            new CustomEvent('value-changed', { detail: {} }),
        );
        expect(form.value.action).toBe('');
    });

    it.each([
        ['#target-list', 'targets', { entity: ['light.porch'] }],
        ['#action-fields', 'fields', { effect: { type: 'value', value: 1 } }],
    ] as const)(
        'takes what the user enters in %s, and says so once',
        async (selector, key, value) => {
            const { form, changes } = await mount();
            const control = part(form, selector);
            const stray = vi.fn();
            form.addEventListener('value-changed', stray);

            control.dispatchEvent(
                new CustomEvent('value-changed', {
                    bubbles: true,
                    composed: true,
                }),
            );
            control.dispatchEvent(
                new CustomEvent('change', {
                    detail: { value },
                    bubbles: true,
                    composed: true,
                }),
            );

            expect(form.value[key]).toMatchObject(value);
            expect(changes).toHaveBeenCalledExactlyOnceWith(form.value);
            expect(stray).not.toHaveBeenCalled();
        },
    );

    it('translates the field labels and description of its server', async () => {
        source.setTranslations('one', 'services', { key: 'Hell' });
        const answers: unknown[] = [];
        let again: () => Promise<unknown> = async () => undefined;
        const { form } = await mount({
            logic: actionLogic({
                createLabelLoader: (fetch) => ({
                    load: (_schema, name, apply) => {
                        again = () => fetch('services', [name.domain]);
                        again().then((strings) => {
                            answers.push(strings);
                            apply({ brightness: 'Hell' } as never);
                        });
                    },
                    cancel: () => {},
                }),
            }),
        });
        const fields = part<HTMLElement & { labels: unknown }>(
            form,
            '#action-fields',
        );
        await vi.waitFor(() =>
            expect(fields.labels).toEqual({ brightness: 'Hell' }),
        );
        expect(answers).toEqual([{ key: 'Hell' }]);

        // no source, no strings
        setHaDataSource(undefined);
        expect(await again()).toEqual({});
    });

    it('leaves Data and fields when the conversion is turned down', async () => {
        const { form, changes, data } = await mount({
            data: '{"brightness": 5}',
            logic: actionLogic({ convert: () => ({ ok: false }) }),
        });
        convert(form).dispatchEvent(
            new CustomEvent('action-convert', { bubbles: true }),
        );
        expect(data.value).toBe('{"brightness": 5}');
        expect(changes).not.toHaveBeenCalled();
    });

    const importStep = async (
        setup: Setup,
        data: Record<string, unknown>,
        jsonata: boolean,
    ) => {
        const parse = vi.fn(actionLogic().parse);
        const replaces = vi.fn(() => true);
        const mounted = await mount({
            ...setup,
            logic: actionLogic({ parse, replaces }),
        });
        part(mounted.form, '#ha-action-import').click();
        const dialog = document.querySelector<HaActionImportDialog>(
            'ha-ws-action-import-dialog',
        )!;
        const parsed = dialog.logic!.parse('light.turn_on');
        const call = parsed.ok && {
            ...parsed.call,
            data,
            summary: { ...parsed.call.summary, jsonata },
        };
        const apply = () =>
            dialog.dispatchEvent(
                new CustomEvent('action-import', { detail: { call } }),
            );
        return { ...mounted, dialog, parse, replaces, apply };
    };

    it.each([
        ['payload', 'jsonata', true],
        ['  ', 'jsonata', false],
        [undefined, 'jsonata', false],
        ['{}', 'json', false],
    ])(
        'says a paste must keep Data only for an expression (%j as %s)',
        async (value, dataType, jsonata) => {
            const { data, dialog, parse } = await importStep(
                { dataType },
                {},
                false,
            );
            data.value = value as string;
            dialog.logic!.parse('light.turn_on');
            expect(parse).toHaveBeenLastCalledWith(
                'light.turn_on',
                expect.anything(),
                { jsonata },
            );
        },
    );

    it('asks its rules whether an import replaces what it holds', async () => {
        const { dialog, replaces } = await importStep(
            { entity: ['light.porch'] },
            {},
            false,
        );
        expect(dialog.logic!.replaces()).toBe(true);
        expect(replaces).toHaveBeenCalledWith(
            expect.objectContaining({ action: 'light.turn_on' }),
        );
    });

    it('keeps an expression in Data through an import', async () => {
        const { data, apply } = await importStep(
            { data: 'payload' },
            { effect: 'x' },
            true,
        );
        apply();
        expect([data.type, data.value]).toEqual(['jsonata', 'payload']);
    });

    it('empties Data for an imported step without any', async () => {
        const { data, apply } = await importStep(
            { data: '{"a":1}', dataType: 'json' },
            {},
            false,
        );
        apply();
        expect(data.value).toBe('');
    });
});
