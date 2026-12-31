import type { NodeCheck } from '../../common/services/IssueService/references';
import { TAGS_ALL } from '../../const';
import { isNonBlank } from '../../helpers/utils';
import { TagNodeProperties } from '.';

export default function issueCheck(config: TagNodeProperties): NodeCheck {
    const ids = config.tags.filter(
        (tag) => tag !== TAGS_ALL && isNonBlank(tag),
    );

    return { references: [{ kind: 'tag', ids }] };
}
