import { EditorRED } from 'node-red';

import type { ServerConnection } from '../types/home-assistant';
import { HomeAssistantEditorEvent } from './const';

declare const RED: EditorRED;

/** By server id; none for a server that isn't deployed. */
const connections = new Map<string, ServerConnection>();

export function updateConnection(
    topic: string,
    connection: ServerConnection,
): void {
    connections.set(topic.split('/')[2], connection);
    RED.events.emit(HomeAssistantEditorEvent.ConnectionUpdated);
}

export const getConnection = (serverId: string): ServerConnection | undefined =>
    connections.get(serverId);
