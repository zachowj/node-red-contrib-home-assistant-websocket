# Translations use one Weblate component with a committed, generated English file

English editor text is edited in the `locale.json` files beside the code. A Weblate component takes exactly one English file, so a script merges them into `locales/en-US/index.json`, which is committed, and CI fails when it is out of date. Each language has one file, `locales/<language>/index.json`.

One component per `locale.json`, which would need no generated file, was rejected: it means about 40 components and several hundred translation files, translators moving between components to finish one language, and a key moved between files losing its translations. The strings are few (about 1,000), so one component stays manageable.
