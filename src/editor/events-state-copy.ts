/**
 * The dialog with an events: state node made from the trigger: state node being
 * edited, for the user to import.
 */
import {
    copyAsEventsState,
    type CopyLoss,
    type TriggerStateSettings,
} from '@ha-websocket/migrations';
import { EditorRED } from 'node-red';

import { SERVER_ADD } from '../const';
import { openCopyDialog } from './copy-dialog';
import { element } from './element';
import { i18n } from './i18n';

declare const RED: EditorRED;

const text = (key: string, args?: Record<string, number>) =>
    i18n(`trigger-state.copy.${key}`, args);

const note = (loss: CopyLoss) =>
    text(`note.${loss.key}`, 'row' in loss ? { row: loss.row } : undefined);

// an unset config node select
const configId = (id: string) => (id === SERVER_ADD ? '' : id);

function openCopy(settings: TriggerStateSettings) {
    const { node, losses } = copyAsEventsState({
        ...settings,
        server: configId(settings.server),
        exposeAsEntityConfig: configId(settings.exposeAsEntityConfig),
    });
    const flow = [
        {
            id: (RED.nodes as unknown as { id: () => string }).id(),
            ...node,
            x: 0,
            y: 0,
            wires: Array.from({ length: node.outputs }, () => []),
        },
    ];

    openCopyDialog({
        heading: text('heading'),
        text: JSON.stringify(flow, null, 4),
        notes: [text('note.import'), text('note.wires'), ...losses.map(note)],
        copyLabel: text('copy'),
        copied: text('copied'),
        copyFailed: text('copy_failed'),
    });
}

/** Has the button open the dialog, with the settings as they are then. */
export function setupEventsStateCopy(
    buttonId: string,
    settings: () => TriggerStateSettings,
) {
    element(buttonId).addEventListener('click', () => openCopy(settings()));
}
