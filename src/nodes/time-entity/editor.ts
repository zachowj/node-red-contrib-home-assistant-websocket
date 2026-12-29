import { EntityType, NodeType } from '../../const';
import { numberEntityEditor } from '../../editor/valueEntity';

export default numberEntityEditor({
    type: NodeType.TimeEntity,
    entityType: EntityType.Time,
    icon: 'font-awesome/fa-clock-o',
    labelKey: 'ha-time-entity.node.default_name',
});
