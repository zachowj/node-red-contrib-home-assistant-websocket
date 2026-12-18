import { EditorRED } from 'node-red';

declare const RED: EditorRED;

export const i18n = (id: string, args?: Record<string, string | number>) => {
    const namespace = 'node-red-contrib-home-assistant-websocket/all';
    let text = RED._(`${namespace}:${id}`, args);
    if (text.indexOf('\n') !== -1) {
        text = text
            .split('\n')
            .map((line) => `<p>${line}</p>`)
            .join('');
    }

    return text;
};

/** A translation as plain text: newlines stay, for a textarea's placeholder. */
export const i18nPlain = (id: string, args?: Record<string, string | number>) =>
    RED._(`node-red-contrib-home-assistant-websocket/all:${id}`, args);
