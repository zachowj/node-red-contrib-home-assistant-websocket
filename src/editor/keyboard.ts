// Node-RED lets Alt and AltGr type characters into an input, but its handler is
// on `window`, where a key typed in a component has the component's host as its
// target, not the input inside. So a character such as AltGr+L or Option+Shift+P
// ran the shortcut on the same keys and was never typed. Listening on `document`
// comes after the component's own handlers and before Node-RED's.

const typesCharacter = (event: KeyboardEvent): boolean =>
    (event.altKey && !event.ctrlKey && !event.metaKey) ||
    event.getModifierState('AltGraph');

export function keepTypedCharactersFromShortcuts(): void {
    document.addEventListener('keydown', (event) => {
        const [input] = event.composedPath();
        if (
            input !== event.target &&
            (input instanceof HTMLInputElement ||
                input instanceof HTMLTextAreaElement) &&
            typesCharacter(event)
        ) {
            event.stopPropagation();
        }
    });
}
