# Translations

The node editor, node statuses and error messages are translated with [Hosted Weblate](https://hosted.weblate.org/projects/node-red-contrib-home-assistant-websocket/). You don't need to edit JSON files or use git.

Besides English, these languages are included: Chinese (Simplified and Traditional), French, German, Japanese, Korean, Portuguese (Brazil), Russian, Slovak and Spanish.

::: warning
The translations started as machine translations, and many haven't been checked by a native speaker. Corrections are very welcome.
:::

Node help in the sidebar and this documentation site are in English only.

## Correct a translation

1. Open the [Weblate project](https://hosted.weblate.org/projects/node-red-contrib-home-assistant-websocket/) and sign in.
1. Pick your language.
1. Search for the text you saw in Node-RED, correct it and save.

Read the translation instructions that Weblate shows next to each string. In short, keep placeholders such as `__count__` and HTML tags as they are, and leave names of code and data, such as `msg.payload` or `entity_id`, in English.

## Add a language

Start a new translation for your language in the [Weblate project](https://hosted.weblate.org/projects/node-red-contrib-home-assistant-websocket/). If you can't, or you would like a language but can't translate it yourself, [open an issue](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues) to ask for it.

A language doesn't have to be complete: text that isn't translated yet shows in English.

## When changes appear

Weblate sends translations to the project as a pull request. After it is merged, they are part of the next release.

## Mistakes in the English text

English isn't edited in Weblate. [Open an issue](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues), or change the `locale.json` file beside the node's code in a pull request.
