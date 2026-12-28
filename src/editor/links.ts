/** Makes a link open in a new tab, without giving that page a way back */
export function openInNewTab(link: HTMLAnchorElement): void {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
}
