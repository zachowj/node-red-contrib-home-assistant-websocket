# Entity Config

The Entity Config node provides configuration options for the different entity type nodes within Node-RED. It’s used to set up and manage the properties and settings for entities, ensuring they behave as expected within your automations and Home Assistant environment.

## Configuration

### Name

- Type: `string`

The name of the entity that will show in Node-RED

### Device

- Type: `string`
- [device config documentation](/node/device-config.md)

A list of devices the entity can be associated with. This is used to group entities together in the UI.

::: warning Caveat
If the entity has already been registered with Home Assistant when no device was selected. The device will not be added to the Home Assistant until after Home Assistant has been restarted.
:::

### Type <Badge text="required"/>

- Type: `string`
- Values: `binary_sensor|button|sensor|switch`

### Entity ID

- Type: `string`

The object ID of the entity, the part after the `.`. The entity type is added as the prefix, so `living_room_fan` on a switch becomes `switch.living_room_fan`. Use only lowercase letters, numbers and underscores. If left blank, Home Assistant creates the entity ID from the friendly name.

::: warning Caveat
The entity ID is only used when the entity is first created in Home Assistant. Changing it later does nothing; rename existing entities in Home Assistant. If the entity ID is already taken, Home Assistant adds a suffix such as `_2`. Requires the Node-RED custom integration 5.2.0 or newer. Older versions ignore it.
:::

### Resend state, attributes, and available

- Type: `boolean`

When the entity in Home Assistant is created the last state, attributes, and available value will also be set. This is only applicable with certain entity nodes.

### Other Properties

Configuration options are available for the selected entities

[https://developers.home-assistant.io/docs/core/entity](https://developers.home-assistant.io/docs/core/entity)
