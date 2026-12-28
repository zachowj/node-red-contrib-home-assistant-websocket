import { css } from 'lit';

import { errorStyles, messageStyles } from './error-message.js';

export const errorBorderColor = css`var(--nrwc-border-color-invalid, var(
    --red-ui-form-input-border-error-color,
    rgb(214, 97, 95)
))`;

/**
 * Node-RED's form look for lib rows, so they line up with the plain `.form-row`
 * rows of the same tray: a 100px label column, 34px inputs and 12px between
 * rows. Unlike Node-RED's rows, the control takes the rest of the row (not
 * 70%), so it grows with the tray, and long labels wrap.
 */
export const formRowStyles = css`
    :host {
        display: block;
        margin-bottom: 12px;
        color: var(--nrwc-text-color, var(--red-ui-form-text-color, #555));
        font-family: var(
            --nrwc-font-family,
            var(
                --red-ui-primary-font,
                'Helvetica Neue',
                Arial,
                Helvetica,
                sans-serif
            )
        );
        font-size: var(--nrwc-font-size, var(--red-ui-primary-font-size, 14px));
        line-height: 20px;
    }

    .row {
        display: flex;
        align-items: flex-start;
        /* The space Node-RED's inline rows have between label and input */
        gap: 4px;
    }

    label {
        flex: none;
        width: 100px;
        padding: 7px 0;
        overflow-wrap: anywhere;
    }

    /* A control beside others, or in a list row: the label only names it */
    :host([bare]) {
        margin-bottom: 0;
    }

    :host([bare]) .row {
        gap: 0;
    }

    :host([bare]) label {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }

    .control {
        flex: 1;
        min-width: 0;
    }

    /* For narrow places such as a condition: the label above the control */
    :host([stacked]) {
        margin-bottom: 0;
    }

    :host([stacked]) .row {
        flex-direction: column;
        align-items: stretch;
        gap: var(--nrwc-stacked-label-gap, 4px);
    }

    :host([stacked]) label {
        width: auto;
        padding: 0;
        color: var(
            --nrwc-text-color-placeholder,
            var(--red-ui-secondary-text-color, #888)
        );
        font-size: 11px;
        font-weight: 500;
        line-height: var(--nrwc-stacked-label-line-height, inherit);
    }

    :host([stacked]) .control {
        flex: none;
    }

    input:not([type='checkbox']) {
        box-sizing: border-box;
        width: 100%;
        height: 34px;
        margin: 0;
        padding: 6px;
        border: 1px solid
            var(
                --nrwc-border-color,
                var(--red-ui-form-input-border-color, #ccc)
            );
        border-radius: 4px;
        background: var(
            --nrwc-input-background,
            var(--red-ui-form-input-background, #fff)
        );
        color: inherit;
        font: inherit;
    }

    input#control:not([type='checkbox']) {
        border-start-start-radius: var(--nrwc-field-start-radius, 4px);
        border-end-start-radius: var(--nrwc-field-start-radius, 4px);
    }

    input:not([type='checkbox']):focus {
        outline: 0;
        border-color: var(
            --nrwc-focus-ring-color,
            var(--red-ui-form-input-focus-color, rgba(85, 150, 230, 0.8))
        );
    }

    input:not([type='checkbox'])[aria-invalid='true'] {
        border-color: ${errorBorderColor};
    }

    ${errorStyles}

    .helper {
        ${messageStyles}
        color: var(--nrwc-text-color-secondary, var(--red-ui-secondary-text-color, #888));
    }
`;
