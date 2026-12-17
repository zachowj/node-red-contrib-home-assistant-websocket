import { css } from 'lit';

import { errorBorderColor } from '../FormRow/form-row-styles.js';

const borderColor = css`var(
    --nrwc-border-color,
    var(--red-ui-form-input-border-color, #ccc)
)`;
const inputBackground = css`var(
    --nrwc-input-background,
    var(--red-ui-form-input-background, #fff)
)`;
const focusColor = css`var(
    --nrwc-focus-ring-color,
    var(--red-ui-form-input-focus-color, #5596e6)
)`;
const hoverBackground = css`var(
    --nrwc-background-hover,
    var(--red-ui-secondary-background-hover, #e6e6e6)
)`;
const mutedColor = css`var(
    --nrwc-text-color-placeholder,
    var(--red-ui-secondary-text-color, #888)
)`;

export const haSelectorStyles = css`
    :host([hidden]) {
        display: none;
    }

    :host([disabled]) {
        opacity: 0.6;
    }

    .input-row {
        display: flex;
        align-items: stretch;
        gap: 4px;
    }

    button {
        box-sizing: border-box;
        margin: 0;
        border: 1px solid ${borderColor};
        border-radius: 4px;
        background: ${inputBackground};
        color: inherit;
        font: inherit;
        cursor: pointer;
    }

    button:hover:not(:disabled) {
        background: ${hoverBackground};
    }

    button:focus-visible {
        outline: 1px solid ${focusColor};
        outline-offset: -1px;
    }

    button:disabled {
        opacity: 0.6;
        cursor: default;
    }

    .field {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 6px;
        min-width: 0;
        min-height: 34px;
        padding: 0 8px;
        border-start-start-radius: var(--nrwc-field-start-radius, 4px);
        border-end-start-radius: var(--nrwc-field-start-radius, 4px);
        text-align: start;
    }

    .field[aria-invalid='true'],
    :host(.input-error) .field {
        border-color: ${errorBorderColor};
    }

    .selection {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 0;
        line-height: 1.15;
    }

    .selection > span {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }

    .detail,
    .placeholder {
        color: ${mutedColor};
    }

    .detail,
    .not-found {
        font-size: 11px;
    }

    .not-found {
        color: var(
            --nrwc-text-color-error,
            var(--red-ui-text-color-error, #ad1625)
        );
    }

    .placeholder {
        flex: 1;
    }

    /* Home Assistant's icons, in the field and the list */
    .field .nrwc-icon,
    ha-ws-listbox .nrwc-option .nrwc-icon {
        width: 24px;
        margin-inline-end: 12px;
        color: ${mutedColor};
    }

    .field .nrwc-icon {
        width: 20px;
        margin-inline-end: 4px;
    }

    .field .nrwc-icon svg.ha-icon {
        width: 20px;
        height: 20px;
    }

    ha-ws-listbox .nrwc-option .nrwc-icon svg.ha-icon {
        width: 24px;
        height: 24px;
    }

    svg.ha-icon {
        fill: currentcolor;
    }

    .arrow {
        flex: none;
        width: 8px;
        height: 8px;
        fill: currentcolor;
        opacity: 0.7;
    }

    .clear,
    .copy {
        flex: none;
        width: 32px;
        padding: 0;
        color: ${mutedColor};
    }

    .copy.copied {
        border-color: var(--nrwc-color-success, #3a3);
        color: var(--nrwc-color-success, #3a3);
    }

    /* Home Assistant's list: a row for each id, then the button that adds one */
    .entries {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .entry {
        display: flex;
        align-items: center;
        min-width: 0;
        min-height: 34px;
        border: 1px solid ${borderColor};
        border-radius: 4px;
        background: ${inputBackground};
    }

    .entry:focus-within {
        outline: 1px solid ${focusColor};
        outline-offset: -1px;
    }

    .entry button {
        border: 0;
        background: transparent;
    }

    .entry button:hover:not(:disabled) {
        background: ${hoverBackground};
    }

    .entry-field {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 6px;
        align-self: stretch;
        min-width: 0;
        padding: 0 8px;
        text-align: start;
    }

    .entry-field .nrwc-icon {
        width: 20px;
        margin-inline-end: 4px;
        color: ${mutedColor};
    }

    .entry-field .nrwc-icon svg.ha-icon {
        width: 20px;
        height: 20px;
    }

    .entry-remove,
    .entry-arrow {
        flex: none;
        align-self: stretch;
        width: 28px;
        padding: 0;
        color: ${mutedColor};
    }

    .entry-arrow {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 24px;
    }

    .entry .not-found {
        flex: none;
    }

    .add {
        align-self: flex-start;
        min-height: 34px;
        padding: 0 12px;
        color: var(
            --nrwc-link-color,
            var(--red-ui-text-color-link, ${focusColor})
        );
    }

    .add-plus {
        margin-inline-end: 4px;
        font-weight: bold;
    }

    .search {
        padding: 4px;
        border-bottom: 1px solid var(--nrwc-border-color-subtle, #ddd);
    }

    .empty {
        padding: 6px 8px;
    }

    .empty,
    .status {
        color: ${mutedColor};
        font-style: italic;
    }

    .status {
        margin-top: 3px;
        font-size: 12px;
        line-height: 16px;
    }

    .sr-only {
        position: absolute;
        /* left where it falls, below the list, it gives the popover 1px to
           scroll */
        top: 0;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
`;
