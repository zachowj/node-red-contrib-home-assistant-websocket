# Raising a minimum version is not a breaking change

A minor release may raise the minimum version of Node.js, Node-RED, Home Assistant or the custom integration. A major release is for changes that make a deployed flow behave differently, or need a hand edit, after the update and the flow upgrade. The user-facing rules are in [Supported Versions](../../docs/getting-started.md#supported-versions).

The strict semver reading, where a raised minimum is breaking, was rejected. The platforms have their own schedules (Node.js 22 reaches end of life in April 2027, Home Assistant releases monthly), so major releases would mostly announce dropped platforms and stop meaning "check your flows".

The limits keep a minor release from stranding anyone on a current setup: Node.js and Node-RED majors are dropped only after their end of life, and Home Assistant is only raised to a version at least 12 months old. The custom integration has no age limit, as we control its releases and it is cheap to update.

Changes forced by Home Assistant don't wait for a major, because holding them back would leave nodes broken. Older releases get no backports.
