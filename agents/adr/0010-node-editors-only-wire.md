# Node editors only wire

A node editor passes values in, reads values out, and calls Node-RED or a shared helper. It holds no view logic: no `html` templates, DOM creation, event listeners or showing and hiding. Markup and static setup are in `editor.html`, view behaviour is in Lit components in `packages/editor-components`, field rules and save-time values are pure functions, and `ha.setup` does the shared wiring. A component that only one node uses may live in the package. ESLint enforces this in every node's editor files, with no exceptions and with `eslint-disable` switched off. Shared editor code in `src/editor/` is not covered, and [ADR 0008](0008-editor-uses-jquery-only-in-its-node-red-wrapper.md) stands.

## Why

- **Copied setup drifts.** Attribute rows, type lists and server wiring were written out in node after node, so a fix had to be made in each.
- **Logic in a tray is hard to test.** It only ran inside Node-RED's editor. Components and pure functions have their own tests.
- **A convention alone doesn't hold.** Without a lint rule, new editors copy whatever is nearest.

## Considered options

- **Named exceptions or `eslint-disable` comments:** rejected. Each one is the example the next editor copies. What a rule can't express moves behind a helper.
- **Keeping one node's behaviour in its editor:** rejected. "Only used once" covers most view logic, so the rule would hold nothing.
- **A Lit component around Node-RED's code editor:** rejected. A helper in `src/editor/node-red/` is enough, as the editor lives and ends with the tray.
