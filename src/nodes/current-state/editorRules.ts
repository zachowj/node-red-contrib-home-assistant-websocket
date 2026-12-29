import { forApplies } from '../../common/conditions/forApplies';
import type { ConditionGroup } from '../../common/conditions/types';

export const editorRules = (values: {
    'current-state-conditions': ConditionGroup | undefined;
}) => ({
    // Hidden where For is ignored, which keeps what it holds
    'for-row': { hidden: !forApplies(values['current-state-conditions']) },
});
