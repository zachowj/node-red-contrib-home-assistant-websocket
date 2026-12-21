# Entity

::: danger RETIRED
The Entity node (`ha-entity`) no longer does anything. It shows an error status, logs how to convert it and creates no entity in Home Assistant. Convert it to a sensor, binary sensor or switch node. It will be removed in 1.0.
:::

## Converting

Its type decides which node replaces it: [Sensor](./sensor.md), [Binary Sensor](./binary-sensor.md) or [Switch](./switch.md). The new node has an [entity config](./entity-config.md), and keeps its settings and wires. Home Assistant keeps the same entity, except inside a subflow.

Convert it in either of these ways:

- **In the editor:** press **Update HA Nodes** in the toolbar, then deploy. Opening an Entity node converts that one node.
- **Before importing a flow:** paste it into the [Scrubber](/scrubber/#upgrading-a-flow) with **Upgrade to current schema** ticked, and follow the import steps there.

::: warning
A converted node inside a subflow doesn't keep its Home Assistant entity. Each instance of the subflow had its own entity; after converting, all instances share one new entity. The old entities are left behind in Home Assistant, and a switch loses its on or off state.
:::
