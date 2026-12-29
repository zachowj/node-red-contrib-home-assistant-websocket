import { i18n } from './i18n';

/**
 * Makes a lib row required: it says so under the control while `control` is
 * empty, on open and after each change. `control` is the row itself for a
 * selector, or the control inside a compound field, which is then the only one
 * marked. Call it after Node-RED has filled the field.
 */
export function requireValue(
    row: HTMLElement & {
        required: boolean;
        error: string;
        markedControl?: Element;
    },
    control: HTMLElement & { value?: unknown } = row,
): void {
    const validate = () => {
        row.error = String(control.value ?? '')
            ? ''
            : i18n('editor-components.common.required');
    };
    row.required = true;
    if (control !== row) row.markedControl = control;
    control.addEventListener('change', validate);
    validate();
}
