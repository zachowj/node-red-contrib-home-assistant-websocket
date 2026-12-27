import '@ha-websocket/editor-components/components/HaHelpBar/HaHelpBar';

import { i18n } from './i18n';

export function insertSocialBar(node?: string) {
    const helpBar = document.createElement('ha-ws-help-bar');
    helpBar.page = node;
    helpBar.labels = {
        title: i18n('home-assistant.ui.text.looking_for_help'),
        documentation: i18n('home-assistant.ui.text.documentation'),
        discussions: i18n('home-assistant.ui.text.discussions'),
        discord: i18n('home-assistant.ui.text.discord'),
    };

    document.querySelector('#dialog-form')?.prepend(helpBar);
}
