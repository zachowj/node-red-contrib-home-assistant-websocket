import { EditorRED } from 'node-red';

declare const RED: EditorRED;

export interface SidebarTab {
    id: string;
    name: string;
    content: HTMLElement;
    /** Shown in the footer while the tab is open */
    toolbar: HTMLElement;
    /** URL of an image whose shape Node-RED fills with the theme's colour */
    icon: string;
    /** Used where Node-RED shows no `icon`, as in version 4's tab menu */
    iconClass: string;
}

/**
 * Adds a tab to Node-RED's sidebar. An open tray shades it, which stops the
 * mouse but not the keyboard.
 */
export function addSidebarTab({ name, toolbar, ...tab }: SidebarTab): void {
    const options = {
        ...tab,
        name,
        label: name,
        closeable: true,
        disableOnEdit: true,
        // Node-RED calls jQuery methods on it
        toolbar: $(toolbar),
    };
    RED.sidebar.addTab(options as any);
}
