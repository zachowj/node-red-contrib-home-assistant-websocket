# Scrubber Tool

The Scrubber tool upgrades an exported flow to the current schema and can clean it up for sharing. Server and location data are removed unless you say otherwise, so to upgrade your own flow, untick **Remove server and location data (for sharing)** first. See [Upgrading a flow](#upgrading-a-flow) for the import steps.

<scrubber />

## Key Features

- **User-Friendly Export**: Simplifies your exported flow, making it easier for others to use.
- **Server Reference Removal**: Eliminates all references to the Home Assistant server.
- **Location Data Cleanup**: Clears `lat`, `lon`, `latitude`, and `longitude` properties from all nodes.
- **Flow Upgrade**: Applies every pending migration to your Home Assistant nodes, and converts `ha-entity` nodes and exposed event nodes.

Server references and location data are removed only while **Remove server and location data (for sharing)** is ticked, which it is by default.

## Upgrading a flow

The [Entity node](/node/entity.md) is retired and does nothing until it is converted. To convert one that is already in your editor, **Update HA Nodes** there is simpler. To convert a flow you are about to import, use the Scrubber.

Leave **Upgrade to current schema** ticked, which it is by default, paste an exported flow or a single node, and press **Run**. To upgrade your own flow, untick **Remove server and location data (for sharing)**, so your server and location settings are kept.

The summary lists each node that was:

- **migrated**: brought to the current schema.
- **converted**: given a new id and an entity config. An `ha-entity` node becomes a sensor, binary sensor or switch node. An event node that is exposed to Home Assistant, such as an events state node, and an old device node keep their type.
- **added**: a new config node, such as the entity config of a converted node. It takes the old node's id, so Home Assistant keeps the same entity.
- **skipped**: left unchanged because it comes from a newer release.
- **failed**: left unchanged because upgrading it raised an error.

Nodes that are already current and nodes from other packages are returned as they were, except that references to a converted node, such as wires, follow its new id.

When anything is converted, paste the whole tab. Wires into a converted node from nodes you didn't paste have to be reconnected.

A converted node inside a subflow doesn't keep its Home Assistant entity. Before, each instance of the subflow had its own entity. After the upgrade, all instances share one new entity: the old entities are left behind in Home Assistant, and the on or off state of a switch, including the one that enables an exposed event node, is lost. The summary warns about each such node.

The flow is upgraded to the schema of the latest release. Before importing it, update `node-red-contrib-home-assistant-websocket` to at least the version named in the summary, because an older version can't tell that the nodes are newer than it knows.

Importing does not replace nodes that are already in your editor. To put the upgraded flow in place of the original, export whole tabs and their subflows for the upgrade, not a selection of nodes, and then:

1. Back up your flows.
2. Delete every tab and subflow that is in the upgraded flow, but don't deploy yet. Deleting a tab doesn't delete its subflows, and Node-RED needs at least one tab, so add an empty one if necessary.
3. Import the upgraded flow. If Node-RED says some nodes already exist, such as your server, choose **View nodes...**, keep the defaults and import the selected nodes. Don't use **Import copy**: it gives the nodes new ids. If an entity config is offered as a **replace** of an existing node, its original is still there: cancel, and delete the original first.
4. Deploy. If a node reports **Invalid entity config** or `DataCloneError`, restart Node-RED.

The first deploy after a conversion, whether you converted with the Scrubber or with **Update HA Nodes**, can log `TypeError: Cannot read properties of undefined` from Node-RED. It happens once, your nodes still start, and you can ignore it.
