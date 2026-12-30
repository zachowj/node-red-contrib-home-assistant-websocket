# node-red-contrib-home-assistant-websocket

[![Release Version][release-shield]][release-link] [![Build Status][buildstatus-shield]][buildstatus-link] [![Coverage][codecov-shield]][codecov-link] [![License][license-shield]](LICENSE.md)

[![BuyMeCoffee][buymecoffee-shield]][buymecoffee-link]

Various nodes to assist in setting up automation using [Node-RED](https://nodered.org/) communicating with [Home Assistant](https://home-assistant.io/).

## Getting Started

Documentation can be found [here](https://zachowj.github.io/node-red-contrib-home-assistant-websocket/).

### Prerequisites

Have Node-RED installed and working, if you need to
install Node-RED see [here](https://nodered.org/docs/getting-started/installation).

- [Node.js](https://nodejs.org) v22+
- [Node-RED](https://nodered.org/) v4.0.0+
- [Home Assistant](https://home-assistant.io) v2026.4+
- [Node-RED custom integration](https://github.com/zachowj/hass-node-red) v5.1.0+, for the nodes and features that use it

See [supported versions](https://zachowj.github.io/node-red-contrib-home-assistant-websocket/getting-started.html#supported-versions) for when these minimums can change.

### Installation

Install via Node-RED Manage Palette

```
node-red-contrib-home-assistant-websocket
```

Install via npm

```shell
$ cd ~/.node-red
$ npm install node-red-contrib-home-assistant-websocket
# then restart node-red
```

For [Home Assistant](https://www.home-assistant.io/hassio/) add-on users:

The Community add-on ships with this node right out of the box.

Under the server node config just check the checkbox for `I use the Home Assistant Add-on`

The add-on can be found here: <https://github.com/hassio-addons/addon-node-red#readme>

## Contribute

- [Setting up Development Environment](https://zachowj.github.io/node-red-contrib-home-assistant-websocket/contributing/development.html)
- [Help with Documentation](https://zachowj.github.io/node-red-contrib-home-assistant-websocket/contributing/documentation.html)

### Translations

The editor is translated with [Hosted Weblate](https://hosted.weblate.org/projects/node-red-contrib-home-assistant-websocket/). The translations started as machine translations, so corrections are very welcome: make them in Weblate, without editing JSON or using git. You can also add a language there, or ask for one by [opening an issue](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues). See [Translations](https://zachowj.github.io/node-red-contrib-home-assistant-websocket/contributing/translations.html).

## Contributors

[List of all contributors](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/graphs/contributors)

[buildstatus-shield]: https://img.shields.io/github/actions/workflow/status/zachowj/node-red-contrib-home-assistant-websocket/ci.yml?branch=main&style=for-the-badge
[buildstatus-link]: https://github.com/zachowj/node-red-contrib-home-assistant-websocket/actions
[codecov-shield]: https://img.shields.io/codecov/c/github/zachowj/node-red-contrib-home-assistant-websocket/main?style=for-the-badge
[codecov-link]: https://codecov.io/gh/zachowj/node-red-contrib-home-assistant-websocket
[license-shield]: https://img.shields.io/github/license/zachowj/node-red-contrib-home-assistant-websocket.svg?style=for-the-badge
[release-link]: https://github.com/zachowj/node-red-contrib-home-assistant-websocket/releases
[release-shield]: https://img.shields.io/github/v/release/zachowj/node-red-contrib-home-assistant-websocket?style=for-the-badge
[buymecoffee-link]: https://www.buymeacoffee.com/zachowj
[buymecoffee-shield]: https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black
