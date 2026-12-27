# New editor code avoids jQuery

Superseded by [ADR 0008](0008-editor-uses-jquery-only-in-its-node-red-wrapper.md).

New editor code uses DOM APIs and the Lit components in `packages/editor-components`, not jQuery. When we change code that uses jQuery, we convert the function or block we're changing, not the whole file.

jQuery stays where Node-RED requires it:

- its own widgets and plugins (`typedInput`, `editableList`, `RED.popover`)
- values that Node-RED hands us as jQuery objects
- requests to the admin API, because Node-RED adds the auth token and the API root URL through `$.ajaxSetup`, which `fetch` bypasses

We aren't rewriting the existing code in one go: a bulk rewrite risks regressions and changes nothing for users. Converting a whole node editor still follows `docs/contributing/editor-components.md`. Converting a whole file whenever we touch it was rejected, since it would bury a small fix in a rewrite.
