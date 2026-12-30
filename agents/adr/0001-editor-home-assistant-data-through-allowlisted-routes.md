# Editor gets Home Assistant data only through server-controlled, read-only channels

The Node-RED editor gets Home Assistant data **only** through two read-only channels, and in both the Node-RED server decides what goes out:

1. **Pull: allowlisted admin routes.** Used for data the editor fetches on demand and the server doesn't keep current, such as translations and icons. Each route either returns data the server already holds or sends one specific read-only Home Assistant WebSocket command over the connection the server config node already has open.
2. **Push: server-published comms topics.** Used for data the server already holds and keeps current, such as registries, entity states, services and integration status. The server publishes it over Node-RED's editor comms connection (`RED.comms.publish`) on `homeassistant/<type>/<serverId>` topics.

There is no generic proxy, no pass-through route, no editor-to-Home Assistant command over comms and no connection from the browser to Home Assistant.

## Scope

What decides whether this applies is where the server reads the data when the request comes in. A route is covered when it answers by reading Home Assistant, either by sending a command or from the server's copy of Home Assistant data (states, registries, services, versions). A route that reads any Home Assistant data is covered, even if most of what it returns is other data, as with `diagnostics`.

A route that answers only from Node-RED's own data is outside this decision, even when that data was later sent to Home Assistant. Examples are `runtimeConfig`, which returns the settings update-config nodes stored on an entity config node, and `storage`. Those routes follow the admin-route permission rule in `CODING_STANDARDS.md`.

## Why

- **Token exposure:** a direct browser connection, or a proxy that forwards arbitrary commands, would put the Home Assistant token in the browser or let anyone with editor access use it. That token is normally an admin token, so an editor user could take over Home Assistant.
- **Add-on installs:** the Node-RED add-on authenticates with the supervisor token, which only works from inside the add-on. The browser has no token it could use.
- **Network setup:** the browser often has no clean path to Home Assistant. Ingress, reverse proxies, CORS and https→http mixed content would each break a direct connection. The Node-RED server already has a working connection.
- **Permissions:** Node-RED's `server.read` permission has to keep meaning "read specific Home Assistant data". A generic proxy would turn it into full Home Assistant access.
- **Two channels, not one:** data that changes all the time (entity states, registries) would need constant polling through routes. Push keeps every open editor current from the one server-side copy. Data fetched rarely and on demand (translations, icons) would bloat comms if it were pushed to every editor.

## Considered options

- **Generic proxy route** (the editor names any WebSocket command and Node-RED forwards it): rejected. Any user with `server.read` could call any command, including ones that change Home Assistant.
- **Direct browser connection to Home Assistant**: rejected for token exposure, the add-on supervisor token and the network problems above.
- **Routes only** (no push): rejected. The editor would have to poll for live entity states and registry changes.

## Choosing a channel

Use a **route** when the editor needs the data occasionally, the server doesn't otherwise hold it, or it is large and only some editors need it. Use a **comms topic** when the server already keeps the data current from Home Assistant events and editors need to see changes live.

## Adding a route

Follow the shape of the translations and icons routes:

1. **One typed, read-only route** in `createRoutes()` (`src/routes.ts`), registered with the other Home Assistant endpoints so it gets the same `server.read` permission, server lookup middleware and cache headers. It sends one specific read-only WebSocket command. Once the server lookup has found the server, it returns 200 with `{}`, not an error status, when Home Assistant isn't connected or the command fails. The choice lists of the action form (`configEntries`, `themes`, `conversationAgents`, `apps`) are slimmed to the fields the editor uses, as a comms topic is. The `mdi` route is an exception: it sends no command and serves icon paths from the bundled `@mdi/js`, which the cache loads once and never clears.
2. **One method** on the server-side frontend resource cache (`src/homeAssistant/FrontendResources.ts`, one per Home Assistant client).
   - **Cached** by default, and cleared the same way as the rest of the cache: on connection open/close and on Home Assistant's `component_loaded` event.
   - **Not cached** when the data can change without one of those events, as the choice lists can. A cached list would stay out of date even after the editor is reloaded; the editor's session cache is enough.
3. **One function** on the editor resource helper (`src/editor/haResources.ts`), so every node gets the same session caching, shared pending requests and quiet failure.

## Adding a comms topic

Follow the shape of `src/nodes/config-server/Comms.ts`:

1. **Published by the server config node's `Comms`**, in response to a Home Assistant event or a connection event it already listens to, on `homeassistant/<type>/<serverId>`. The editor never sends anything Home Assistant-bound over comms.
2. **Slimmed to the fields the editor uses.** A new topic never forwards whole Home Assistant objects: each field sent is a field every editor user can read. The `areas`, `floors`, `labels` and `services` topics predate this rule and still send them whole.
3. **Retained** when it is a full snapshot (so a newly opened editor gets it; `entities` is also changed in place to stay current), **not retained and throttled** when it is a stream of changes (as with `entity`).
4. **Sized for the ingress proxy.** Home Assistant ingress caps a message at 16 MiB (4 MB before Home Assistant 2026.4), and the editor staggers its subscriptions in `src/editor.ts` so retained topics don't arrive together. Keep new snapshots small, and add new subscriptions to that staggered list.

**Permissions differ between the channels.** Comms has no per-topic permission. Any authenticated editor session (or the anonymous default user, if one is configured) receives every topic, whatever its `server.read` permission. Data that should be gated by permission belongs behind a route.

Write or command channels from the editor to Home Assistant are outside this pattern and need their own decision.
