# The editor uses jQuery only in its Node-RED wrapper

Editor code uses the DOM and the Lit components in `packages/editor-components`. jQuery is allowed only in `src/editor/node-red/`, a few functions for what Node-RED offers only through jQuery: hearing the field changes it triggers, making authenticated admin requests, and adding a sidebar tab. They take and return plain elements, values and promises. ESLint enforces the boundary.

This supersedes [ADR 0003](0003-new-editor-code-avoids-jquery.md), which kept existing jQuery until someone changed the code around it.

## Why

- **Converting only on touch didn't finish the job.** Shared files such as the sidebar and the alerts are rarely changed, so they kept jQuery, Handlebars and jQuery UI next to Lit.
- **0003's concern was regressions from a bulk rewrite.** The round-trip e2e check now covers every node on a flow, and the work goes one area at a time.
- **One seam.** If Node-RED drops jQuery or changes how it announces changes, one folder changes.

## Considered options

- **A chainable `$`-like API of our own:** rejected. It rebuilds jQuery, and most of it would wrap one DOM call.
- **A small library such as cash-dom:** rejected. It can't receive events triggered by Node-RED's jQuery, which is the main reason a wrapper is needed.
- **`fetch` for admin requests:** rejected. We would copy how Node-RED adds its token and root URL, and follow every change to it.
- **One component per node tray:** rejected. Node-RED fills and saves fields by id in the document, before a parent component has rendered and never inside a shadow root.

## Consequences

- During the conversion the lint rule has an allowlist of files, which only shrinks.
- Fields that Node-RED binds are watched with `onFieldChange`, not `addEventListener`, which misses the changes Node-RED triggers.
