export const editorRules = ({ entityId }: { entityId?: string }) => ({
    'node-input-property': { entityId: String(entityId ?? '') },
});
