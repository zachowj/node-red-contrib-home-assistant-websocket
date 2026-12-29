import { EntityType, NodeType } from '../../const';
import { numberEntityEditor } from '../../editor/valueEntity';

export default numberEntityEditor({
    type: NodeType.Text,
    entityType: EntityType.Text,
    icon: 'font-awesome/fa-font',
    labelKey: 'ha-text.node.name',
});
