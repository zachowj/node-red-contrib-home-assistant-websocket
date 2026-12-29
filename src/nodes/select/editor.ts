import { EntityType, NodeType } from '../../const';
import { numberEntityEditor } from '../../editor/valueEntity';

export default numberEntityEditor({
    type: NodeType.Select,
    entityType: EntityType.Select,
    icon: 'font-awesome/fa-list',
    labelKey: 'ha-select.node.name',
});
