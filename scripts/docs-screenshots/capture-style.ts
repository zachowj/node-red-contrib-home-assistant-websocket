/**
 * Editor chrome that is hidden before a docs screenshot is captured:
 * Node-RED's own pop-ups would cover the top of the dialog, and the
 * "Looking for help?" social bar is not part of the node's form.
 */
export const HIDDEN_ELEMENT_SELECTORS = [
    '#red-ui-notifications',
    '#ha-social-bar',
] as const;

export const CAPTURE_CSS = `${HIDDEN_ELEMENT_SELECTORS.join(', ')} { display: none !important; }`;
