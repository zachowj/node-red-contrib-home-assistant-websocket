// Sets the text from a `copy` listener, so that nothing has to be selected:
// while a modal dialog is open, an element added to the body can't be
function copyWithCommand(text: string): boolean {
    const listen = (event: ClipboardEvent) => {
        event.clipboardData?.setData('text/plain', text);
        event.preventDefault();
        event.stopImmediatePropagation();
    };
    document.addEventListener('copy', listen, { capture: true });
    try {
        return document.execCommand('copy');
    } catch {
        return false;
    } finally {
        document.removeEventListener('copy', listen, { capture: true });
    }
}

/**
 * Puts `text` on the clipboard, also over plain HTTP, where there is no
 * clipboard API. Call it from a click. Resolves to whether it did.
 */
export default async function copyText(text: string): Promise<boolean> {
    try {
        // throws without a clipboard API, rejects when the browser refuses
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return copyWithCommand(text);
    }
}
