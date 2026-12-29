import { EntityType, NodeType } from '../../const';
import { numberEntityEditor } from '../../editor/valueEntity';

export default numberEntityEditor({
    type: NodeType.Number,
    entityType: EntityType.Number,
    icon: 'font-awesome/fa-hashtag',
    labelKey: 'ha-number.node.name',
});
