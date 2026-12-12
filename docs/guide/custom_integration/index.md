# Getting Started

## Installation

To install this custom integration, you can use [HACS](https://hacs.xyz/) or follow the manual installation instructions provided in the [README](https://github.com/zachowj/hass-node-red/blob/master/README.md#installation).

## Tip

When configuring an entity in Node-RED, consider filling in the "Entity ID" field before your first deployment. This will create the entity with the specified `entity_id`, for example `sensor.<entity id>`. If the "Entity ID" field is left blank, the `entity_id` is created from the "friendly name". If both are blank, it will default to `sensor.nodered_<node id>`, where `<node id>` is a unique identifier assigned by Node-RED. The "Entity ID" field is only used when the entity is first created. The `entity_id` can be changed later in Home Assistant. The "Entity ID" field requires the Node-RED custom integration 5.2.0 or newer.

![Tip Image](./images/tip.png)
