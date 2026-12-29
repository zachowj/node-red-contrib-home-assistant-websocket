import { css } from 'lit';

/**
 * Node-RED's small dialog button (`red-ui-button-small`), for a shadow root.
 * Goes with `dialogButtonStyles`, which gives it its colours, and goes first,
 * so that hover wins over focus.
 */
export const smallButtonStyles = css`
    button:focus {
        outline: 1px solid var(--nrwc-dialog-button-focus-ring, #5596e6);
        outline-offset: 1px;
        color: var(--nrwc-dialog-button-color-focus, #666);
    }

    button {
        height: 20px;
        min-width: 20px;
        padding: 0 5px;
        font-family: inherit;
        font-size: 10px;
        line-height: 18px;
        white-space: nowrap;
        user-select: none;
    }

    button:not(:disabled):active {
        background: var(--nrwc-dialog-button-background-active, #efefef);
        color: var(--nrwc-dialog-button-color-active, #666);
    }
`;
