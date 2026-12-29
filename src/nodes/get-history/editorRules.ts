import { EntityFilterType } from './const';

export const editorRules = ({ entityIdType }: { entityIdType: string }) => ({
    // a pattern is typed, with a preview, not picked
    'node-input-entityId': {
        regex: entityIdType === EntityFilterType.Regex,
    },
});
