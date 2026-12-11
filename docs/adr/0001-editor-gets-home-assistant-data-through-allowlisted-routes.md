# The editor gets Home Assistant data only through allowlisted Node-RED routes

The Node-RED editor reads Home Assistant data, such as translations and icons, only through **allowlisted, read-only Node-RED admin routes**. Each route sends one specific Home Assistant WebSocket command over the connection the server config node already has open. There is no generic proxy to Home Assistant, and the browser never connects to Home Assistant directly.

## Why

- **Token exposure.** A direct browser connection, or a proxy that forwards arbitrary commands, would need the Home Assistant access token in the browser or would let any editor user act with it. That token is normally an admin token, so any Node-RED user could take over Home Assistant.
- **Add-on installs.** The Home Assistant add-on authenticates with the supervisor token, which only works inside the add-on. The browser has no token it could use.
- **Network paths.** Ingress, reverse proxies, CORS and https→http mixed content all block or complicate a browser-to-Home-Assistant connection. Node-RED already has a working connection.
- **Permissions.** Routes are registered with `RED.auth.needsPermission('server.read')`, so Node-RED's permission model keeps deciding what an editor user can reach. A generic proxy would bypass it.

## Consequences

Adding a new kind of Home Assistant data for the editor follows one pattern:

1. One typed admin route in `src/routes.ts` that sends specific read-only commands. It returns `200 {}` when Home Assistant is unreachable or the command fails.
2. One cached method on `FrontendResources` (`src/homeAssistant/FrontendResources.ts`), cleared when the connection opens or closes and when Home Assistant loads an integration.
3. One function on the editor helper (`src/editor/haResources.ts`), which remembers results for the editor session, shares pending requests and fails quietly.

Write routes, command routes and pass-through routes to Home Assistant from the editor are not allowed.
