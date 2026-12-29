import { trimEventType } from './editorSave';

export const editorRules = ({ eventType }: { eventType: string }) => ({
    // without an event type, the node gets all events
    eventAlert: { hidden: !!trimEventType(eventType) },
});
