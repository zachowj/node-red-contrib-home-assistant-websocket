# Editor gets Home Assistant data only through allowlisted Node-RED routes

The Node-RED editor gets Home Assistant data (translations, icons, and anything added later) **only** through allowlisted, read-only Node-RED admin routes. Each route either returns data the server already holds or sends one specific read-only Home Assistant WebSocket command over the connection the server config node already has open. There is no generic proxy, no pass-through route and no connection from the browser to Home Assistant.

## Why

- **Token exposure:** a direct browser connection, or a proxy that forwards arbitrary commands, would put the Home Assistant token in the browser or let anyone with editor access use it. That token is normally an admin token, so an editor user could take over Home Assistant.
- **Add-on installs:** the Node-RED add-on authenticates with the supervisor token, which only works from inside the add-on. The browser has no token it could use.
- **Network setup:** the browser often has no clean path to Home Assistant. Ingress, reverse proxies, CORS and https→http mixed content would each break a direct connection. The Node-RED server already has a working connection.
- **Permissions:** Node-RED's `server.read` permission has to keep meaning "read specific Home Assistant data". A generic proxy would turn it into full Home Assistant access.

## Considered options

- **Generic proxy route** (the editor names any WebSocket command and Node-RED forwards it): rejected. Any user with `server.read` could call any command, including ones that change Home Assistant.
- **Direct browser connection to Home Assistant**: rejected for token exposure, the add-on supervisor token and the network problems above.

## Adding a Home Assistant resource

Follow the shape of the translations and icons routes:

1. **One typed, read-only route** in `createRoutes()` (`src/routes.ts`), registered with the other Home Assistant endpoints so it gets the same `server.read` permission, server lookup middleware and cache headers. It sends one specific read-only WebSocket command. Once the server lookup has found the server, it returns 200 with `{}`, not an error status, when Home Assistant isn't connected or the command fails.
2. **One cached method** on the server-side frontend resource cache (`src/homeAssistant/FrontendResources.ts`, one per Home Assistant client), cleared the same way as the rest of the cache: on connection open/close and on Home Assistant's `component_loaded` event.
3. **One function** on the editor resource helper (`src/editor/haResources.ts`), so every node gets the same session caching, shared pending requests and quiet failure.

Write or command routes from the editor to Home Assistant are outside this pattern and need their own decision.
