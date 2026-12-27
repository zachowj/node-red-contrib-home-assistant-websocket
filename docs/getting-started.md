---
sidebarDepth: 2
---

# Getting Started

## Prerequisites

Ensure you have Node-RED installed and running. If not, follow the [installation guide](https://nodered.org/docs/getting-started/installation).

- [Node.js](https://nodejs.org): v22+
- [Node-RED](https://nodered.org/): v4.0.0+
- [Home Assistant](https://home-assistant.io): v2024.3+

## Installation

### Using the Palette Manager

1. Open the [Palette Manager](https://nodered.org/docs/user-guide/editor/palette/manager) in Node-RED.
2. Search for `node-red-contrib-home-assistant-websocket`.
3. Install the package.

### Using npm from the Command Line

```bash
$ cd ~/.node-red
$ npm install node-red-contrib-home-assistant-websocket
# Restart Node-RED
```

### Home Assistant Add-on

The Community Home Assistant add-on includes this set of nodes pre-installed and pre-configured for connection to Home Assistant. You can start building your [first automation](./first-automation.md) immediately.

Find the add-on here: [Home Assistant Add-on](https://github.com/hassio-addons/addon-node-red#readme).

## Configuration

1. Add an **Events: all** node to your workspace and open its settings.
2. Click the pencil icon next to the **Server** field.

   ![screenshot](./images/getting-started_01.png)

3. Locate your local Home Assistant instance or manually enter the Base URL.

   ![screenshot](./images/getting-started_03.png)

4. Enter an **Access Token** in the server configuration, then save the settings and deploy the changes.

After deploying, you should see a green status box below the **Events: all** node, indicating connection (e.g., "connected" or "state_changed"). If the box is open and shows "connecting" or "disconnected," double-check the Base URL or access token.

### Context Storage

The Home Assistant nodes use a Node-RED global context store for node enabled states, entity last values, settings changed by Update Config nodes, and hidden issues. Open the Home Assistant sidebar and select the database icon to choose a store. Until you select one, the Node-RED default store is used, with one exception: if the default store is memory-only and there is exactly one `localfilesystem` store, the nodes use the `localfilesystem` store. This is checked each time Node-RED starts and is not saved as your selection. The name of the store in use is written to the Node-RED log. If you later add a second `localfilesystem` store, the nodes go back to the default store and the data is not copied. To keep your data, add it, restart Node-RED, then select the first store in the sidebar.

::: warning
The default Node-RED context store is normally memory-only. Unless the selected store persists its data, these values are lost when Node-RED restarts. The integration cannot determine whether every custom store is persistent. Filesystem stores can buffer writes, so a sudden shutdown may still lose recent changes.
:::

Configure a persistent store in Node-RED's `settings.js`, for example:

```js
contextStorage: {
   default: 'memory',
   memory: { module: 'memory' },
   persistent: { module: 'localfilesystem' },
},
```

Restart Node-RED after changing its context configuration. With this example `persistent` is used without any further steps, unless you have selected another store in the sidebar. In that case, or if you have more than one `localfilesystem` store, select `persistent` in the sidebar. See [Node-RED context storage](https://nodered.org/docs/user-guide/context) for configuration and flush options.

#### Home Assistant add-on

The add-on doesn't configure a context store, so add one yourself:

1. Open the add-on's `settings.js`, which is `/addon_configs/a0d7b954_nodered/settings.js` on the Home Assistant host. You can reach it with the Samba share add-on (the `addon_configs` share) or a file editor that can open that folder. The `settings.js` in Home Assistant's own configuration folder is not used.
2. Add the `contextStorage` setting shown above inside `module.exports = {`. If the file already has a `contextStorage` setting with a `localfilesystem` store, don't add another. If it has a setting without one, add the `persistent` store to it.
3. Restart the add-on: in Home Assistant go to **Settings** → **Apps** (**Add-ons** in older versions) → **Node-RED** → **Restart**.

#### Existing data and changing stores

Existing Home Assistant storage is imported from `node-red-contrib-home-assistant-websocket.json`; the old file is retained as a backup. If the selected store is memory-only or its persistence is unknown, migration remains pending and the file is imported again after a restart. This lets you add and select a persistent store without losing the original data. Once the data is in a `localfilesystem` store, migration is marked complete. Changing stores copies the current data and replaces this integration's data in the destination; the source is left untouched. If a selected store is removed or cannot be read, select an available store and restart Node-RED. Data from the unavailable store cannot be copied automatically.

- **Base URL:** The web address and port for accessing the Home Assistant frontend (e.g., http://localhost:8123, http://192.168.x.x, or http://example.duckdns.org).
- **Access Token:** Generated in Home Assistant. See the [instructions below](#generate-access-token) for creating one.

### Tips

- To prevent reloading all flows on deployment, change the deploy type to **Modified Flows** or **Modified Nodes**. This only reloads the flows you've modified.

  ![screenshot](./images/getting_started_02.png)

- If new entities aren't appearing in the autocomplete results, try unchecking **Cache Autocomplete Results** in the server configuration and restart Node-RED.

### Generate Access Token

::: danger WARNING
The user creating the access token must belong to the administrator group for this package to function correctly.
:::

1. Go to your Home Assistant home page. In the bottom left corner, click on the blue circle with your initial (e.g., "J").

   ![screenshot](./images/generate-token_01.png)

2. Scroll to the bottom of the page and click **Create Token**.
3. Name the token for easy identification.
4. Copy the generated access token into Node-RED.

   ![screenshot](./images/generate-token_02.png)

#### Additional Tips

- Creating a separate Home Assistant user for Node-RED allows you to track which entities were modified by Node-RED.
- After configuring the WebSocket connection using the **Events: all** node, consider removing it for better performance. Instead, use specific nodes like **Events: state** or **Trigger: state**, or apply an event filter to avoid overloading the WebSocket message queue.
