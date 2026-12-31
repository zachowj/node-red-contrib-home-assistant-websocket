import { EditorRED } from 'node-red';

import { addSidebarTab } from '../node-red/sidebar';
import { setupDiagnosticButton } from './diagnostics-button';
import { createPanel } from './panel';
import { setupStorageButton } from './storage-button';

declare const RED: EditorRED;

function toolbarButton(id: string, icon: string): HTMLElement {
    const button = document.createElement('a');
    button.id = id;
    button.className = 'red-ui-footer-button';
    button.href = '#';
    const glyph = document.createElement('i');
    glyph.className = `fa ${icon}`;
    button.append(glyph);
    return button;
}

export function initSidebar() {
    RED.events.off('runtime-state', initSidebar);

    const toolbar = document.createElement('div');
    toolbar.append(
        toolbarButton('home-assistant-storage-button', 'fa-database'),
        toolbarButton('home-assistant-diagnostics-button', 'fa-stethoscope'),
    );

    addSidebarTab({
        id: 'ha_sidebar',
        name: 'Home Assistant',
        content: createPanel(),
        toolbar,
        icon: 'icons/node-red-contrib-home-assistant-websocket/ha-logo.svg',
        iconClass: 'ha-sidebar-icon',
    });

    setupDiagnosticButton();
    setupStorageButton();
}
