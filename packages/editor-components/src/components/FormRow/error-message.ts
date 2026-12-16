import { css, html, nothing } from 'lit';

/** The size and spacing of the texts under a field. */
export const messageStyles = css`
    margin-top: 3px;
    font-size: 12px;
    line-height: 16px;
`;

/** The look of `renderError()`, for the shadow root that renders it. */
export const errorStyles = css`
    .error {
        ${messageStyles}
        color: var(
            --nrwc-text-color-error,
            var(--red-ui-text-color-error, #ad1625)
        );
    }
`;

/**
 * The error text under a field or list, with the id that its
 * `aria-describedby` points at. Nothing while `error` is empty.
 */
export function renderError(error: string) {
    return error ? html`<div class="error" id="error">${error}</div>` : nothing;
}
