# Update Config

The Update Config node allows you to update the configuration of entities within Home Assistant. This node is used for dynamically adjusting the settings of entities, ensuring they stay in sync with your automation requirements.

The settings in the [entity config](/node/entity-config.md) are the entity's defaults, and this node changes them while a flow is running. The entity config shows the current value under each setting that was changed. If Node-RED loses its connection, or Home Assistant restarts, the changes are sent again when it reconnects.

The entity goes back to the defaults when:

- this node gets a [reset](#reset)
- the entity config is deployed or Node-RED restarts, unless you keep the changes

## Keeping changes

To keep the changes when you deploy, turn on **Keep runtime config changes in context** in the [entity config](/node/entity-config.md#keep-runtime-config-changes-in-context). They also survive a Node-RED restart if the [context store](/getting-started.md#context-storage) is persistent.

The latest change to each setting is used. If you edit a setting in the entity config and deploy, the new value replaces the kept change to that setting. If a kept limit of a number no longer fits with one you edited, both limits go back to the defaults.

## Configuration

### Name

- Type: `string`

A name for the node.

### Server

- Type: `string`

The node id of a [Server Config](/node/config-server.md) node.

### Entity Config

- Type: `string`

The node id of an [entity config](/node/entity-config.md). This can be overridden by the `payload.id` property on the msg object.

## Inputs

All properties must be under `msg.payload` and will be ignored if not.

Some properties are only for select or number entities. If one is sent to another type of entity, the node reports an error and nothing is updated.

### Example input

Example of the `msg.payload` object.

```json
{
  "id": "d9d27ac6b4ebf78f",
  "icon": "mdi:lightbulb",
  "name": "My Light",
  "entityPicture": "/local/images/my_light.png"
}
```

### id

- Type: `string`

The node id of an entity config.

### reset

- Type: `boolean`

Set to `true` to drop all the changes made by this node, and go back to the settings in the entity config. Other properties in the same message are used instead of the defaults.

```json
{
  "reset": true
}
```

A name, icon, entity picture or unit of measurement that's blank in the entity config goes back to its default straight away. Requires the Node-RED custom integration 6.0.0 or newer. With older versions, it's cleared the next time the entity is registered, such as when you deploy the entity config or Home Assistant restarts.

If the value of a number or select entity doesn't fit the default limits or options, it changes the same way as when you deploy.

### icon

- Type: `string`

The icon to use for the entity.

### name

- Type: `string`

The friendly name to use for the entity.

### entityPicture

- Type: `string`

The entity picture to use for the entity.

### options

- Type: `string[]`

The options of a select entity.

### minValue

- Type: `number`

The minimum value of a number entity. If the current value is below it, Home Assistant moves the value up to it and Listen nodes fire.

### maxValue

- Type: `number`

The maximum value of a number entity. It must be higher than the minimum. If you only send one limit, it's checked against the entity's other one, so send both to move to a range that doesn't overlap. If the current value is above it, Home Assistant moves the value down to it and Listen nodes fire.

### stepValue

- Type: `number`

The step of a number entity. It must be higher than 0.

### mode

- Type: `auto | box | slider`

How a number entity is shown in Home Assistant.

### unitOfMeasurement

- Type: `string`

The unit of measurement of a number entity.

## Examples

<InfoPanelOnly>

[link](https://zachowj.github.io/node-red-contrib-home-assistant-websocket/node/update-config.html#examples)

</InfoPanelOnly>

<DocsOnly>

#### Usage example

![screenshot](./images/update_config_use01.png)

@[code](@examples/node/update-config/use01.json)

</DocsOnly>
```
