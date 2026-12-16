# Editor web components live in a private workspace package

The Lit web components used by the node editors (typed input, output properties, Home Assistant selectors, condition editors) live in a private pnpm workspace package in this repo, `packages/editor-components/` (`@ha-websocket/editor-components`). The editor imports it by package name. The package is never published on its own: it ships inside the node package and is versioned with it through release-please. It started as the separate `node-red-web-components` repo and was brought in as one import (#2207); the old repo is archived as its history.

## Why

- **The components change together with the nodes.** Moving condition editing onto `ha-ws-conditions-node-editor` changes both the components and the node configs and migrations. One package in the same repo means one PR per change, with no version bumps between repos.
- **No external consumers.** The components exist for this repo, so a published library would add release work with nothing to gain.
- **Separate toolchain.** The components need Lit decorators (`experimentalDecorators`, `useDefineForClassFields: false`), Storybook and Playwright browser tests. A separate package keeps Storybook and the browser tests out of the root setup, and the decorator settings out of the server build. The editor build compiles the package from source, so `tsconfig.editor.json` has to set the decorator options too.

## Considered options

- **Fold the source into `src/editor/components/`:** rejected. The Storybook and Playwright settings would spread into the root editor build and test setup.
- **Keep a separate repo (published, submodule or path dependency):** rejected. Every condition change would need two PRs and version juggling, and there are no outside users to justify it.

## Consequences

- The package follows this repo's Prettier and ESLint setup, with Lit and Storybook rules as package-scoped overrides.
- Root `pnpm test`, and so the husky hooks, run only the package's Node unit tests. The Storybook and e2e browser tests run in a separate CI job that installs Playwright.
- Commits that touch the package count toward the node package's version and changelog.
