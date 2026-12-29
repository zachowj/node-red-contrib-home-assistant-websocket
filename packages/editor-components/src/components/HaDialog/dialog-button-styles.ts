import { css, type CSSResult } from 'lit';

/**
 * The colours and border of a button of Node-RED's dialogs, at rest, hovered
 * and disabled, for the buttons `button` selects. Sizes are the component's
 * own, as is focus, which goes before these so that hover wins.
 */
export const dialogButtonStylesFor = (button: CSSResult) => css`
    ${button} {
        box-sizing: border-box;
        margin: 0;
        border: 1px solid var(--nrwc-border-color, #ccc);
        border-radius: 2px;
        background: var(--nrwc-dialog-button-background, #fff);
        color: var(--nrwc-dialog-button-color, #888);
        cursor: pointer;
    }

    ${button}:hover {
        background: var(--nrwc-dialog-button-background-hover, #e6e6e6);
        color: var(--nrwc-dialog-button-color-hover, #666);
    }

    ${button}:disabled,
    ${button}.primary:disabled {
        border-color: var(--nrwc-border-color, #ccc);
        background: var(--nrwc-dialog-button-background, #fff);
        color: var(--nrwc-dialog-button-color-disabled, #bbb);
        cursor: default;
    }
`;

/** For a shadow root whose every button is a dialog button. */
export const dialogButtonStyles = dialogButtonStylesFor(css`button`);
