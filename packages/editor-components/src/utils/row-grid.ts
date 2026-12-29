/**
 * The `style` of a list row laid out as a column of `firstColumn` and one with
 * the rest. Inline, as a row is drawn in the editable list's shadow root, where
 * a wrapper's styles don't reach.
 */
export const rowGridStyle = (firstColumn: string) =>
    `display:grid;grid-template-columns:${firstColumn} minmax(0,1fr);gap:5px;width:100%;align-items:center`;
