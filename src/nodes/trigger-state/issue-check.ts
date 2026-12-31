import type { Issue } from '../../common/services/IssueService';
import { getInvalidIds } from '../../common/services/IssueService/check';
import { IssueType } from '../../common/services/IssueService/const';
import { NodeType } from '../../const';
import { RED } from '../../globals';
import { NodeProperties } from '../../types/nodes';
import { TriggerStateProperties } from '.';
import { isCastConstraint, isCastOutput, isListComparator } from './castState';
import { ComparatorPropertyType, TargetType } from './const';

/** What is wrong with a row that uses habool, if anything. */
function haboolProblem(comparatorType: string, castState: boolean) {
    if (castState) return 'habool_cast_state';
    if (!isListComparator(comparatorType)) {
        return 'habool_comparator';
    }
}

function getHaboolIssues(config: TriggerStateProperties): Issue[] {
    const conditions = (config.constraints ?? []).map((row, index) => ({
        kind: 'condition',
        index,
        problem:
            String(row.comparatorValueDatatype) === 'habool' &&
            haboolProblem(
                row.comparatorType,
                isCastConstraint(config.stateType, row),
            ),
    }));
    const outputs = (config.customOutputs ?? []).map((row, index) => ({
        kind: 'output',
        index,
        // an output that is always sent compares nothing
        problem:
            row.comparatorPropertyType !== ComparatorPropertyType.Always &&
            String(row.comparatorValueDataType) === 'habool' &&
            haboolProblem(
                row.comparatorType,
                isCastOutput(config.stateType, row),
            ),
    }));

    return [...conditions, ...outputs].flatMap(({ kind, index, problem }) =>
        problem
            ? {
                  type: IssueType.InvalidConfig,
                  message: RED._(`trigger-state.issue.${problem}_${kind}`, {
                      row: index + 1,
                  }),
                  identity: `${kind}-${index + 1}`,
              }
            : [],
    );
}

export default function issueCheck(config: TriggerStateProperties): Issue[] {
    const issues: Issue[] = [];

    const constraintTargetIds = (config.constraints ?? [])
        .filter((c) => c.targetType === TargetType.EntityId && c.targetValue)
        .map((c) => c.targetValue);
    const invalidIds = getInvalidIds(IssueType.StateId, config, [
        ...new Set([
            ...(config.entities?.entity ?? []),
            ...constraintTargetIds,
        ]),
    ]);
    for (const id of invalidIds) {
        const message = RED._(`home-assistant.service.issue.entity_not_found`, {
            entity_id: id,
        });
        issues.push({
            type: IssueType.StateId,
            message,
            identity: id,
        });
    }

    return [...issues, ...getHaboolIssues(config)];
}

export function isTriggerStateProperties(
    node: NodeProperties,
): node is TriggerStateProperties {
    return node.type === NodeType.TriggerState;
}
