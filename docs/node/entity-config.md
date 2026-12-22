# Entity Config

The Entity Config node provides configuration options for the different entity type nodes within Node-RED. It’s used to set up and manage the properties and settings for entities, ensuring they behave as expected within your automations and Home Assistant environment.

## Configuration

### Name

- Type: `string`

A label for this config node in Node-RED only. It isn't sent to Home Assistant. If left blank, the node shows the friendly name.

### Device

- Type: `string`
- [device config documentation](/node/device-config.md)

A list of devices the entity can be associated with. This is used to group entities together in the UI.

::: warning Caveat
If the entity has already been registered with Home Assistant when no device was selected. The device will not be added to the Home Assistant until after Home Assistant has been restarted.
:::

### Type <Badge text="required"/>

- Type: `string`
- Values: `binary_sensor|button|number|select|sensor|switch|text|time`

The type is set by the node the config is created from, and can't be changed later. It's only shown when the config is created from somewhere that works with any type, such as the [Update Config](/node/update-config.md) node. To use another type, create a new entity config, select it in the nodes that use the old one, and delete the old one. If Node-RED is connected to Home Assistant when you deploy, deleting the old config also removes its entity.

### Entity ID

- Type: `string`

The object ID of the entity, the part after the `.`. The entity type is added as the prefix, so `living_room_fan` on a switch becomes `switch.living_room_fan`. Use only lowercase letters, numbers and underscores. If left blank, Home Assistant creates the entity ID from the friendly name.

::: warning Caveat
The entity ID is only used when the entity is first created in Home Assistant. Changing it later does nothing; rename existing entities in Home Assistant. If the entity ID is already taken, Home Assistant adds a suffix such as `_2`, and the custom integration logs a warning in the Home Assistant log. If you delete the entity in Home Assistant and Node-RED registers it again, Home Assistant gives it back its old entity ID. Requires the Node-RED custom integration 5.2.0 or newer. Older versions ignore it.
:::

### Resend state, attributes, and available

- Type: `boolean`

When the entity in Home Assistant is created the last state, attributes, and available value will also be set. This is only applicable with certain entity nodes.

### Keep runtime config changes in context

- Type: `boolean`

The settings here are the entity's defaults. A flow can change some of them, such as the name or the maximum value, with the [Update Config](/node/update-config.md) node. This option sets where those changes are kept:

- **Unticked:** in memory. The entity goes back to what is set here when you deploy this config or restart Node-RED.
- **Ticked:** in the [context store](/getting-started#context-storage). The changes are kept when you deploy, and when Node-RED restarts if the store is persistent. Editing a setting here and deploying replaces the change to that setting.

Either way, a flow can [reset the entity](/node/update-config.md#reset) to what is set here at any time. Settings that haven't been changed by a flow always come from here.

### Other Properties

Configuration options are available for the selected entities

[https://developers.home-assistant.io/docs/core/entity](https://developers.home-assistant.io/docs/core/entity)
