import { show } from '../element';

/**
 * Calls `handler` with the field each time it changes. Use it for every field
 * Node-RED fills: Node-RED announces its changes (each field's when the tray
 * opens, and its own widgets') only through jQuery, so `addEventListener`
 * misses them.
 *
 * `field` is an element or a selector; nothing happens when no element matches.
 * With `immediate`, `handler` is also called right away. Returns a function
 * that stops it.
 */
export function onFieldChange<T extends HTMLElement>(
    field: string | T,
    handler: (field: T) => void,
    { immediate = false }: { immediate?: boolean } = {},
): () => void {
    const element =
        typeof field === 'string' ? document.querySelector<T>(field) : field;
    if (!element) return () => {};

    const listener = () => handler(element);
    $(element).on('change', listener);
    if (immediate) listener();

    return () => {
        $(element).off('change', listener);
    };
}

/** A checkbox's value is whether it is checked. */
function fieldValue(element: HTMLInputElement): string | boolean {
    // The attribute, as a lib checkbox has it on its host element
    const isCheckbox = element.getAttribute('type') === 'checkbox';
    return isCheckbox ? element.checked : element.value;
}

/**
 * Shows each element of `form` with `data-show-when` while its rule passes,
 * starting now:
 *
 * - `id`: the field is ticked, or has a value
 * - `!id`: it isn't
 * - `id=a|b`: its value is one of these
 *
 * A row inside a hidden row stays hidden, so nested rules all have to pass.
 */
export function bindShowWhen(form: ParentNode): void {
    form.querySelectorAll<HTMLElement>('[data-show-when]').forEach((row) => {
        const rule = row.dataset.showWhen as string;
        const [name, values] = rule.replace(/^!/, '').split('=');
        const negated = rule.startsWith('!');
        const field = form.querySelector<HTMLInputElement>(`#${name}`);
        // The e2e round-trip check fails on a rule that names no field
        if (!field) return;

        onFieldChange(
            field,
            () => {
                const value = fieldValue(field);
                const passes = values
                    ? values.split('|').includes(String(value))
                    : Boolean(value);
                // Unlike `hidden`, this also wins from a row's own `display` rule
                $(row).toggle(passes !== negated);
            },
            { immediate: true },
        );
    });
}

/**
 * Marks each element under `root` with a `data-require-one` attribute as an
 * error while none of the checkboxes in it is ticked, now and on each change.
 */
export function bindRequireOne(root: Element): void {
    root.querySelectorAll('[data-require-one]').forEach((group) => {
        const boxes = [
            ...group.querySelectorAll<HTMLInputElement>('[type=checkbox]'),
        ];
        const mark = () =>
            group.classList.toggle(
                'input-error',
                !boxes.some(({ checked }) => checked),
            );
        boxes.forEach((box) => onFieldChange(box, mark));
        mark();
    });
}

/**
 * Shows the rows that match the selector `rows` while `test` passes for the
 * field's value, starting now. A checkbox's value is whether it is checked.
 * Works on Node-RED's rows and on lib rows.
 */
export function showRowsWhen(
    rows: string,
    field: string,
    test: (value: string | boolean) => boolean,
): void {
    onFieldChange(
        field,
        (element: HTMLInputElement) => {
            // Unlike `hidden`, this also wins from a row's own `display` rule
            $(rows).toggle(test(fieldValue(element)));
        },
        { immediate: true },
    );
}

/**
 * The properties to set, by field name or element id. `hidden` hides or shows
 * the element, and wins over a row's own `display` rule.
 */
export type ControlProperties = Record<string, Record<string, unknown>>;

/** A config node's field, a node's field or any element, in that order. */
const control = (id: string) =>
    document.getElementById(`node-config-input-${id}`) ??
    document.getElementById(`node-input-${id}`) ??
    document.getElementById(id);

/**
 * Runs a node's editor rule over the fields `ids`, now and on each change of
 * one, typing and a conditions editor's changes included, and sets what it
 * returns. An id is a field's name or an element's id.
 */
export function followFields<Values>(
    ids: (keyof Values & string)[],
    rule: (values: Values) => ControlProperties,
): void {
    const fields = ids.map((id) => [id, control(id)] as const);
    const apply = () => {
        const values = Object.fromEntries(
            fields.map(([id, field]) => [
                id,
                field ? fieldValue(field as HTMLInputElement) : undefined,
            ]),
        ) as Values;
        Object.entries(rule(values)).forEach(([id, properties]) => {
            const target = control(id);
            if (!target) return;
            const { hidden, ...rest } = properties;
            if (hidden !== undefined) show(target, !hidden);
            Object.assign(target, rest);
        });
    };
    fields.forEach(([, field]) => {
        if (field) $(field).on('change input conditions-changed', apply);
    });
    apply();
}

/**
 * Keeps the outputs field on the port map of `list`, now and on each change:
 * not only on Done, as the Appearance tab's port labels read it too.
 */
export function bindPortMap(
    list: HTMLElement & { portMap: Record<number, number> },
): void {
    const write = () => {
        const field = control('outputs') as HTMLInputElement;
        field.value = JSON.stringify(list.portMap);
    };
    list.addEventListener('change', write);
    write();
}
