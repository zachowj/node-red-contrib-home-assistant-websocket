import { EntityType, NodeType } from '../../const';
import { sensorEntityEditor } from '../../editor/valueEntity';

export default sensorEntityEditor({
    type: NodeType.BinarySensor,
    entityType: EntityType.BinarySensor,
    icon: 'font-awesome/fa-check-circle-o',
    labelKey: 'ha-binary-sensor.node.name',
});
