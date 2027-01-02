# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

## [1.0.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.89.1...v1.0.0) (2027-01-02)


### ⚠ BREAKING CHANGES

* Events: all now outputs state_changed events with a null new_state when an entity is removed.
* **wait-until:** wait until's property, comparator and value are replaced by conditions, and msg.payload.property, comparator, value and valueType give an error unless Block Input Overrides is on. Use msg.payload.conditions. Upgraded checks behave as before, except where the upgrade notes on the node's docs page say otherwise.
* **wait-until:** msg.payload.entityId, msg.payload.entity_id and msg.payload.entityIdFilterType give an error. Use msg.payload.entities instead.
* Home Assistant older than 2024.3 is now refused.
* **action:** An action that takes a single entity_id as a data field, such as logbook.log, fails when entity_id is set as a target. Set it in the action fields or the data instead.
* **action:** msg.payload.domain and msg.payload.service give an error. Use msg.payload.action instead.
* **current-state:** when a message has both payload.entityId and payload.entity_id, the current state node now uses payload.entityId
* **events-state:** With conditions, For in events: state now means that the conditions have passed for that long, not only that the state hasn't changed to one that fails them. There is no option to keep the old behavior.
* **get-entities:** get entities state rules compare values the way conditions do. Greater than and less than only compare numbers, so text such as dates always fails; is and is not with a msg, flow, global or JSONata number compare as numbers; starts with on a property that isn't text compares it as text instead of throwing; in and not in with an unset value fail and pass instead of throwing; and an empty regex matches nothing.
* **sensor:** a sensor or binary sensor set while disconnected no longer errors, so flows that relied on the error, for example with a Catch node, no longer get it.
* **trigger-state:** trigger: state handles its list of entities differently. A blank entry no longer matches every entity, and a node with only blank entries reports that an entity is required and doesn't start. An entity ID that is listed more than once sends one message, not one for each time it is listed. With "Output on connect", the messages are sent in the order of the list when it has only entity IDs.
* **events-state:** events: state handles its list of entities differently. A blank entry no longer matches every entity, and a node with only blank entries reports that an entity is required and doesn't start. An entity ID that is listed more than once sends one message, not one for each time it is listed. With "Output on Connect", the messages are sent in the order of the list when it has only entity IDs.
* **wait-until:** wait until handles its list of entities differently. A template that renders blank no longer matches every entity, and with nothing else to wait for, the input fails instead of waiting or timing out. An invalid regex fails the input. A message that narrows the list to one entity now gets the current state check, so it can pass at once or fail with "not found".
* current state's If State and State Type are replaced by conditions. Upgraded checks behave as before, except: greater than and less than only compare numbers, a condition on a missing state fails, `is` and `is not` with a msg, flow, global or JSONata number compare as numbers, the number cast reads the whole state, the boolean cast no longer treats any non-empty state as true, and `not in` with an unset value passes.
* poll state's If State and State Type are replaced by conditions. Upgraded checks behave as before, except: greater than and less than only compare numbers, a condition on a missing state fails, `is` and `is not` with a flow, global or JSONata number compare as numbers, the number cast reads the whole state, the boolean cast no longer treats any non-empty state as true, and `not in` with an unset value passes.
* The Entity node (`ha-entity`), deprecated since 0.45.0 (September 2022), no longer works. Convert each one with "Update HA Nodes" in the editor and deploy, or, before importing a flow, with the Scrubber's "Upgrade to current schema" option: https://zachowj.github.io/node-red-contrib-home-assistant-websocket/scrubber/ A converted node inside a subflow gets a new Home Assistant entity, shared by all instances of the subflow. The stub is removed in 1.0.

### Features

* **action:** convert JSON data into action fields ([@zachowj](https://github.com/zachowj)) ([3430abe](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3430abe8746f159eca6a08279e30dae09c0e0b10))
* **action:** convert JSONata data into action fields ([@zachowj](https://github.com/zachowj)) ([bf27ac9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bf27ac9d26a9cb08fa078ca568104a558c179bc6))
* **action:** edit an action's fields in a form ([@zachowj](https://github.com/zachowj)) ([206e8f5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/206e8f5392694dbf57ff2d3de7292ba1656304fc))
* **action:** let tts.speak pick several media players ([@zachowj](https://github.com/zachowj)) ([ae22d84](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ae22d8432f14a88c3ed1a95ccb89ab5b26fc2daa))
* **action:** list a node that receives the old entity_id target ([@zachowj](https://github.com/zachowj)) ([b64b768](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b64b7689caae625905eed41a97b710477d6f5677))
* **action:** mark the fields set in data ([@zachowj](https://github.com/zachowj)) ([4c53501](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4c5350198df86adc6cd1983d092cce6304cfa42b))
* **action:** remove payload.domain and payload.service ([@zachowj](https://github.com/zachowj)) ([b183aa2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b183aa28407873be5445ae5f8b51999d9a99c001)), refs [#2507](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2507)
* **action:** stop moving entity_id from the target to the data ([@zachowj](https://github.com/zachowj)) ([71df296](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/71df296e2ce00d4b6161ea1dcc5f171a9c1bf06a)), refs [#2508](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2508)
* **action:** suggest values for fields that take an ID ([@zachowj](https://github.com/zachowj)) ([52f644c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/52f644c35a6cd4ebc9c2f3085a7092edf4a30e83))
* **conditions:** add does not contain, is null and is not null ([#2644](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2644)) ([@zachowj](https://github.com/zachowj)) ([56990b8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/56990b8b2d4dbe9470b133a6f60010b8e28234fc))
* **conditions:** read the input message in condition evaluation ([@zachowj](https://github.com/zachowj)) ([85d38dd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/85d38dd9d6b659fb2d68497dfdb391a674811246))
* **config-server:** publish connection status to the editor ([@zachowj](https://github.com/zachowj)) ([f43f6d4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f43f6d4a5d4492cd0da2fb5b4d87c5bf13712ecd))
* default Input Override to block on new sensor and binary sensor nodes ([#2324](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2324)) ([@zachowj](https://github.com/zachowj)) ([3501cbd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3501cbd9eafcfd4a9829d668721474a81c3564bc))
* **device:** read device action fields from msg, context, env or JSONata ([#2560](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2560)) ([@zachowj](https://github.com/zachowj)) ([1ad079d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1ad079de11e2c62ffafdd6986939963735680183))
* **device:** show a spinner while events and capabilities load ([@zachowj](https://github.com/zachowj)) ([0fee553](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0fee5532c3022af09de77431f47c18526bf9e784))
* **device:** show each event's icon in the event list ([@zachowj](https://github.com/zachowj)) ([3510d95](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3510d9518fc8dc622772f2626accd5988eac8c7a))
* **device:** take the device node out of beta ([#2590](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2590)) ([@zachowj](https://github.com/zachowj)) ([7a568fe](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7a568fe2d3dd4b6a008fc314471495f20bd0afea))
* **editor-components:** action field selectors and form components ([#2312](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2312)) ([@zachowj](https://github.com/zachowj)) ([2fd5159](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2fd5159e80ad1998e20cf5b1f3dcd0e03bfc5591))
* **editor-components:** add get entities condition types to the conditions editor ([@zachowj](https://github.com/zachowj)) ([0536444](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/05364446fdb3cf51cf96043a181feb8bcf3bff59))
* **editor-components:** disable paste for conditions a node doesn't offer ([@zachowj](https://github.com/zachowj)) ([5045657](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/50456570c6b1e16fb84af3776994f8d6347c4c2c))
* **editor-components:** suggest named values in the property combobox ([@zachowj](https://github.com/zachowj)) ([4cf37f1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4cf37f1471926412563e4da1c841704f0253856e))
* **editor-components:** suggest only the node entity's properties ([@zachowj](https://github.com/zachowj)) ([70d86f7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/70d86f72f529fb0474fb7cc345660445dde92264))
* **editor:** keep the sidebar's lists current while it is open ([@zachowj](https://github.com/zachowj)) ([c02edc7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c02edc72e727f9c6e65e2dfd6157066882debd48))
* **editor:** lock action and device forms without server data ([@zachowj](https://github.com/zachowj)) ([240e9aa](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/240e9aa0fe33c3f9828c53f574ea2a33d8fafabb))
* **editor:** place devices with no area by their parent device or hub ([#2586](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2586)) ([@zachowj](https://github.com/zachowj)) ([f5bf3a1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f5bf3a1d84204db066dc45214dbc8180714e67c0))
* **editor:** rank picker searches by name, place and domain (@Swamp-Ig) ([160b01f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/160b01f0a3a8a5583f8a68a19d844a7b0c4565c8))
* **editor:** show checkboxes as toggle switches ([@zachowj](https://github.com/zachowj)) ([987ee84](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/987ee8447ab0aaa13c1ccb5f4ad483398fad4e10))
* **editor:** show the area and device in the entity picker (@Swamp-Ig) ([ba1f2e8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ba1f2e822ad08c4770074081fe607222a96c593e)), refs [#2098](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2098)
* **editor:** use the Home Assistant logo for the sidebar tab ([@zachowj](https://github.com/zachowj)) ([8e52ff3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8e52ff3344b0c0c928bcfaaedadf36ab39f149b5))
* **entity-config:** add an option to keep runtime changes over a deploy ([#2297](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2297)) (@Swamp-Ig) ([3b7fafb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3b7fafb2e1816ccd0cbac8a1ed529b59398610b0))
* **entity-config:** show the current value of settings changed at runtime ([#2296](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2296)) (@Swamp-Ig) ([dec91b8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dec91b8c6cef9f346a0a83799342fdd2a8fd56a5))
* **events-state:** keep the pre-1.0 For on upgraded nodes ([@zachowj](https://github.com/zachowj)) ([12bec27](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/12bec27612ad1cafe0f8f7d66ec44a2a5596f3a1)), refs [#2603](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2603)
* **events-state:** make For cover all conditions (@Swamp-Ig) ([07beb87](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/07beb872c11325d12f079fb24de7d4e209364a39))
* **get-entities:** accept a condition tree in msg.payload.conditions ([@zachowj](https://github.com/zachowj)) ([ca6b5d5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ca6b5d56a97da877f91f542c331dcca7d1def0a6))
* **get-entities:** add device, area, floor and label conditions ([@zachowj](https://github.com/zachowj)) ([e2e1727](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e2e1727ed94bafc50afcd79eb33a705ba9f7119f))
* **get-entities:** compare states the way conditions do (@Swamp-Ig) ([18960fb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/18960fbdb950c962353b33ff230582e8e142c031))
* **get-entities:** fit registry operators to their property and keep old rule results ([#2647](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2647)) ([@zachowj](https://github.com/zachowj)) ([adfb857](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/adfb8577067cdd03c2efdc55bac34197b74ad0a5))
* **get-entities:** list a condition's missing entity in the sidebar ([@zachowj](https://github.com/zachowj)) ([43e7bf7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/43e7bf7602e85431c536a0f495e58234f0eefe57)), refs [#2633](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2633)
* **get-entities:** pick the group and drop context conditions ([@zachowj](https://github.com/zachowj)) ([9a65ea7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9a65ea78daf52c80791cb8757875f455fc39af4e))
* **get-entities:** run msg.payload.rules as conditions ([@zachowj](https://github.com/zachowj)) ([6e63d18](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6e63d188bb4645364e884aa8163f9c2ba3205288))
* **get-entities:** search text with contains and test aliases with in ([@zachowj](https://github.com/zachowj)) ([7b620e0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7b620e00b3dbfa21801f1169e45e64dd9bc695e2))
* **get-entities:** use the conditions editor and condition trees ([@zachowj](https://github.com/zachowj)) ([93c3965](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/93c3965350c5e88dacba49b0cd9e138b393d0ad6))
* group a node's sidebar issues by their type ([@zachowj](https://github.com/zachowj)) ([a2995ce](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a2995ce4c5520a8ecb15ab27890fe4f0a8adafe6)), refs [#2592](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2592)
* group the sidebar's issue list by flow ([@zachowj](https://github.com/zachowj)) ([f89b240](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f89b24086ac4125cda675ae7e629e64728e54e09))
* hide sidebar issues per node and issue type ([@zachowj](https://github.com/zachowj)) ([8257bd2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8257bd23da8c97e8eb4b0421a858413895d281b1)), refs [#2592](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2592)
* link to Weblate from the help bar for languages not yet proofread ([@zachowj](https://github.com/zachowj)) ([e388d8d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e388d8da0a27edcc00956bc9601e9ac4a3029c3a))
* list get entities label rules that find more since 0.84 ([@zachowj](https://github.com/zachowj)) ([3d3e39d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3d3e39da9599ac9593a70362d8bad15a569a2cdd))
* list nodes that may behave differently after upgrading to 1.0 ([@zachowj](https://github.com/zachowj)) ([4155ff7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4155ff7384326ee10fe170402cd9dc781b566bcf)), refs [#2517](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2517)
* read the integration's features and send entity values in values ([#2589](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2589)) ([@zachowj](https://github.com/zachowj)) ([db4387d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/db4387d081f4d167596c71c50b4e0f430b3d5915))
* replace If State on current state with conditions ([@zachowj](https://github.com/zachowj)) ([50baca8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/50baca8a9fb39aa5d5fbd6352d45fe6ce6fd81d1))
* replace If State on poll state with conditions ([@zachowj](https://github.com/zachowj)) ([1d83b38](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1d83b38a3c96f324db7190577c3bd3bd158ea879))
* report a missing entity named by an Entity condition ([@zachowj](https://github.com/zachowj)) ([9a6340c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9a6340ca59a02c1bc001f3d080d999a4015d8c71))
* require custom integration 5.1.0 ([@zachowj](https://github.com/zachowj)) ([40f74b7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/40f74b7df388223e96f0aca27e8a4a5d1465f3cc)), refs [#2572](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2572)
* require Home Assistant 2026.4 ([@zachowj](https://github.com/zachowj)) ([9dd1f95](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9dd1f9595862d8c52d2c0133f8e779a17bd392ad)), refs [#2512](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2512)
* retire the Entity node ([@zachowj](https://github.com/zachowj)) ([4d71f0c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4d71f0cb03e7fec25b2c24262b89e1016320924a))
* **routes:** list config entries, themes, conversation agents and apps ([@zachowj](https://github.com/zachowj)) ([1e534a5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1e534a5e2d31263bc20e6a4b6aa4c452535228ad))
* **sensor:** add get mode to sensor and binary sensor ([@zachowj](https://github.com/zachowj)) ([abe9a7f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/abe9a7f7963ee7f2c5b85876c09f9f1d69e8da51))
* **sensor:** add listen mode to sensor and binary sensor ([@zachowj](https://github.com/zachowj)) ([b90fc61](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b90fc61064048568c1423725de8de1cdf5e6e76e))
* **sensor:** save a set while Home Assistant is away ([@zachowj](https://github.com/zachowj)) ([ffa29bb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ffa29bb1e103320b2bcd8ad2273b062989958a4c))
* show server status in the sidebar above its issues ([@zachowj](https://github.com/zachowj)) ([100a962](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/100a962d01960d126de38bb410a3182d6c28c3ff))
* **storage:** use a persistent context store automatically when there is one ([@zachowj](https://github.com/zachowj)) ([4e08e36](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4e08e36aae85b7094659561c0a4134ebb24e8306)), refs [#2504](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2504)
* **time:** add option to ignore unknown and unavailable ([@zachowj](https://github.com/zachowj)) ([83b52eb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/83b52ebd2064dca1d1b09491b56a4c2ac1e2b247))
* **trigger-state:** create an Events: state copy of a node ([@zachowj](https://github.com/zachowj)) ([0424781](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0424781e116ac630ad2056bb00d86d12036da60c))
* **update-config:** add a reset to go back to the entity config's settings ([#2295](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2295)) (@Swamp-Ig) ([4f1832d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4f1832d5d525760433c1df53da8b1ca8a1914e0b))
* upgrade a flow to the current schema in the Scrubber ([@zachowj](https://github.com/zachowj)) ([a00adc1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a00adc15cfcb7630bbb2544f24fa9df0fd9f21b1))
* **wait-until:** accept the old inputs until 2.0 ([@zachowj](https://github.com/zachowj)) ([f73300e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f73300e21aa12849fb5f1e413398405b7cca71dc)), refs [#2602](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2602)
* **wait-until:** remove the old entity inputs ([@handcraftedbygod](https://github.com/handcraftedbygod)) ([f9fe227](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f9fe22762dabf8da0a7563f717ade96669c812d6)), refs [#2509](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2509)
* **wait-until:** replace the comparison with conditions ([@zachowj](https://github.com/zachowj)) ([0a4e50f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0a4e50f6f3a948ed4cb6233da061936dc33b97ee)), refs [#2510](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2510)


### Bug Fixes

* **action:** count entity_id action field in issue check (@BalderSKY) ([c5dbafe](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c5dbafe65cbaef7973e0600641d02cab1915fa86))
* **action:** fill fields only with values they can show, and warn about the rest ([#2474](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2474)) ([@zachowj](https://github.com/zachowj)) ([65db70c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/65db70c2a347a06a6cb13f0e75127d75ca3e8b84))
* **action:** fold Advanced once it holds no Data or merge context ([@zachowj](https://github.com/zachowj)) ([efbed30](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/efbed30067d5e8679171c6dac2b22ed16479b04d))
* **action:** keep field descriptions under the input when the label wraps ([@zachowj](https://github.com/zachowj)) ([8145399](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/814539937f27d20f360c2f3a50ab76d41997936b))
* **action:** keep moving entity_id from the target to the data until 2.0 ([@zachowj](https://github.com/zachowj)) ([9b7c2f5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9b7c2f5ae3b0186294a031f63823694331868085)), refs [#2605](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2605)
* **action:** replace configured targets with the ones set in the message (@Swamp-Ig) ([f8b3950](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f8b39509cc5c407b111027b7f03cae3213c64931))
* **action:** say when a template stops Convert to fields ([@zachowj](https://github.com/zachowj)) ([0b67534](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0b6753493ad16e8b6b777457eeecbe6f8dc949d5))
* **action:** send queued messages in order and keep going after an error (@Swamp-Ig) ([80a63ed](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/80a63ed96d803681f35c1de6407ea5d93252535f))
* **action:** show alternate template tags checkbox after an import ([@zachowj](https://github.com/zachowj)) ([476d7d3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/476d7d3facb727bbc74e87d9880c49abe5a0cb13)), refs [#2477](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2477)
* **action:** show every field when a target is dynamic ([@zachowj](https://github.com/zachowj)) ([0dc47c0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0dc47c04809908bba46ada8e0055cb80551963e0))
* apply the time entity and update config migrations ([@zachowj](https://github.com/zachowj)) ([17e701c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/17e701c43402f05f189bb973cf4d03f296cfe25f))
* **build:** resolve docs includes in the in-editor help ([@zachowj](https://github.com/zachowj)) ([975cbc0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/975cbc0005075f5a5bd69ac72ba704cb92e7d535))
* clear missing action and tag issues once they appear ([@zachowj](https://github.com/zachowj)) ([a40c8e8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a40c8e82be2d20ff882a718dc837e5d5c1feb6a4)), refs [#2624](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2624)
* **config-server:** find Home Assistant with admin auth or a custom admin root ([@zachowj](https://github.com/zachowj)) ([133bdcb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/133bdcb505bf51fb3b2266477700432eae4fb3a9))
* **config-server:** give the base URL field a border ([@zachowj](https://github.com/zachowj)) ([9dab50a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9dab50a6142c48754cf107c82cccca0930422fb7))
* **current-state:** clear the For that 0.89.x ignored on upgrade ([@zachowj](https://github.com/zachowj)) ([a65c3a5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a65c3a5f60ffdc7e91b77cb4f8b67ff47859e254))
* **current-state:** let payload.entityId win over payload.entity_id ([@zachowj](https://github.com/zachowj)) ([3571694](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/35716948a5cf8258e4f93db3541afb33c140adfd))
* **deps:** override http-cache-semantics to 4.3.0 ([@zachowj](https://github.com/zachowj)) ([31e15d7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/31e15d766e815dcda016ce0995d79a12be6da507))
* **deps:** update dependency home-assistant-js-websocket to ^9.11.0 (@Swamp-Ig) ([b6ccfd0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b6ccfd0443e16db64e03b320e1478efc7fc39d3c))
* **deps:** update dependency ws to ^8.23.3 ([@renovate](https://github.com/renovate)[bot]) ([7761282](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7761282b8509ce42eaa9858b2eaa9a486dce0740))
* **deps:** update dependency ws to ^8.23.4 ([@renovate](https://github.com/renovate)[bot]) ([367ec62](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/367ec624be0774a0d416a0ab9e94c429b47ca8b7))
* **device:** hide the trigger and action list until a device is chosen ([#2570](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2570)) ([@zachowj](https://github.com/zachowj)) ([e7dea96](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e7dea962ad94819b9f36c38c9eb0ef4848877719))
* **device:** label the event row for the node's type when its tray opens ([@zachowj](https://github.com/zachowj)) ([4c288b1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4c288b1d80ef0cfb72499396e94b461ed1e2dbca))
* **device:** say triggers when the trigger list fails to load ([@zachowj](https://github.com/zachowj)) ([c282d91](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c282d9129c14019236e9a434a80495dc0812b528))
* **device:** show the message for an unknown device type (@Swamp-Ig) ([a713642](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a7136421fa60f2f25bfd9962da353a061bc2fe0b)), refs [#2421](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2421)
* **device:** support selector-based extra fields in editor and runtime ([#2294](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2294)) ([@webdevsamran](https://github.com/webdevsamran)) ([70a9e14](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/70a9e1496e2a763f9c20ef4c1ecfe350c1188d11))
* **editor-components:** bring condition labels closer to their fields ([@zachowj](https://github.com/zachowj)) ([5ff6c64](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5ff6c649166cf9604335ec6c678277f076b5275e))
* **editor:** align wrapped buttons in the context storage popup ([@zachowj](https://github.com/zachowj)) ([310da73](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/310da7345c0ef6b3eca8a28e8c04b95385bd618e))
* **editor:** copy over plain HTTP, and don't report a copy that failed ([@zachowj](https://github.com/zachowj)) ([cc0c53a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cc0c53a4b86c6406a711d868d4ba320f27df3b0d))
* **editor:** disable Save in the storage dialog until a store is picked ([@zachowj](https://github.com/zachowj)) ([df961fd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/df961fd839d71d600bfc3ef4d6e9d3b5dccae343))
* **editor:** don't throw when a node is upgraded as its tray opens ([@zachowj](https://github.com/zachowj)) ([23ddd3a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/23ddd3a366e8a969bd30b4b49384079f83aedb9d)), refs [#2634](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2634)
* **editor:** keep condition drag and drop after a re-attach ([@therajchhetri](https://github.com/therajchhetri)) ([536eefc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/536eefcd13c46c60379c5d0853fb05d813f4d7d4))
* **editor:** keep drag highlight and casts on the moved conditions (@BalderSKY) ([272276f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/272276f7a5e119dafbd252f74ce6bf8b0f4d0819))
* **editor:** keep the entity snapshot current for newly opened editors ([@zachowj](https://github.com/zachowj)) ([7ebfac6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7ebfac6ac1175b34217c03cd6624c1254b099a94))
* **editor:** leave nodes on locked flows out of Update HA Nodes ([@zachowj](https://github.com/zachowj)) ([cc56a55](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cc56a55b9a66ef1713e58a8ec964d7cb6e11ce91)), refs [#2531](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2531)
* **editor:** level the header warning triangle with the Home Assistant logo ([@zachowj](https://github.com/zachowj)) ([3d7c151](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3d7c151339d096abe0eaaa5b1785adc12162f89a))
* **editor:** link upgrade notices to their breaking change section ([@zachowj](https://github.com/zachowj)) ([6e8bfce](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6e8bfce0798fd206baec8561b4e7f0f224ef5cd9))
* **editor:** make links in alert boxes readable in the dark theme ([@zachowj](https://github.com/zachowj)) ([cf653e3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cf653e3960d665c1a0b950f1c357e538f6a90209))
* **editor:** re-check the Available warning when the entity config changes (@JayChauhan2) ([cf646c1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cf646c1dbe26be531d4ecabdfba46d6fd8b54501))
* **editor:** remove the unfilled placeholder from the device capability error ([@zachowj](https://github.com/zachowj)) ([3bd4ca6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3bd4ca643360ffb55519add53fb3e850192e5736)), refs [#2564](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2564)
* **editor:** say that a hidden node is shown again ([@zachowj](https://github.com/zachowj)) ([e367b9a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e367b9aba3ec8a4dc9e46c8ba27f95aa6e32b9a6))
* **editor:** say when a suggestion search failed ([@zachowj](https://github.com/zachowj)) ([2a4fa54](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2a4fa54077a659de58f9f65fad8062cb306c467d))
* **editor:** shorten the mode options to "get" and "set" ([@zachowj](https://github.com/zachowj)) ([e500a88](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e500a884a04bdb85fe90bb266481efc8d83c8ad3))
* **editor:** show a tooltip on values and types that are cut off ([@zachowj](https://github.com/zachowj)) ([4de5122](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4de51228e59252f88e4ad4ec23f7c4909a13c674))
* **editor:** stop device fields changing values the user didn't type ([@zachowj](https://github.com/zachowj)) ([634a88d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/634a88d742a652d3e72716353bfe65e7efb073f4))
* **editor:** style the badges in the node help panel ([@zachowj](https://github.com/zachowj)) ([85b74ab](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/85b74ab03e333e83d5a1407a8aee2f4c2adcb7b0))
* **editor:** type AltGr and Option characters in lib inputs ([@zachowj](https://github.com/zachowj)) ([8d03845](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8d03845d475f36ac2379ea49ae496f2aa99ef82a))
* **editor:** validate JSONata expressions with Node-RED parser (@BalderSKY) ([be428a4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/be428a4c6943fe07d6405ca9db92e19b99b17654))
* **entity-config:** mark a select without options invalid with its tray closed ([@zachowj](https://github.com/zachowj)) ([e5a9309](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e5a9309d78088d96bb3e33473fedf09fff174ab7))
* **entity:** omit availability when its msg path has no parent ([@zachowj](https://github.com/zachowj)) ([c0b570c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c0b570cd400bf4359c010b33743e44cce5bf92db)), refs [#2641](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2641)
* **events-all:** output the connecting, connected, disconnected and error client events (@Swamp-Ig) ([73ea80b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/73ea80b14c2a07de8ea237177cc36c919a22dd92))
* **events-calendar:** check events before sending, honour the exposed switch and keep the fetch error status (@Swamp-Ig) ([0d5f778](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0d5f778ace0e1d175ab3ed8650326303563427b1)), refs [#2364](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2364)
* **events-state:** cancel For timers when the node is switched off ([@zachowj](https://github.com/zachowj)) ([04ac990](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/04ac990119f4ea47bb4e8d9ccb8f9ed89f5b325a)), refs [#2623](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2623)
* **events-state:** handle blank, repeated and invalid entities, and wait for the enabled state ([@zachowj](https://github.com/zachowj)) ([dd0b893](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dd0b89363a36e2ee9d1b27b6dbb85981963ceecc))
* **events-state:** stop the "for" timer when the node closes (@Swamp-Ig) ([9259352](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9259352ae0a78ef3d80d003eccfd15ac0b8c1bc6))
* **exposed-node:** show a failed switch registration on every exposed node ([@zachowj](https://github.com/zachowj)) ([35abbc8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/35abbc8874e6e0f410549cbff8028a2321877e1e))
* **fire-event:** pass Home Assistant errors to the message (@Swamp-Ig) ([5b561b9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5b561b922c11d71a1d7a5359e50c15b66b646511)), refs [#2358](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2358)
* **get-entities:** match null and number registry values (@Swamp-Ig) ([35e5e31](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/35e5e3172455820cdeaf02093a133420c2a34824))
* **i18n:** translate the editor into the languages Node-RED supports ([#2550](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2550)) ([@zachowj](https://github.com/zachowj)) ([67a939c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/67a939c9f82acc874b6b50b6de81d963e8a85530))
* **i18n:** update Chinese (Simplified Han script) translation (Jason) ([09f47b1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/09f47b18c54752dcab43e035a8f390396baabd62))
* **i18n:** update Chinese (Simplified Han script) translation (Jason) ([a4f3a5e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a4f3a5e53d39c14dcc24046f9b5ef440b7332c10))
* **i18n:** update Chinese (Traditional Han script) translation (Jason) ([e1c68bb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e1c68bb22ba14bd7bf172be2fd1a8507e58e3f0f))
* **i18n:** update French translation (Jason) ([0f21007](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0f21007c9007d8475c3063304f7c1dcb25bc02e2))
* **i18n:** update French translation (Jason) ([dc4cba5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dc4cba5e27b4f873f663ba9ce87e2277d1bfd67a))
* **i18n:** update German translation (Jason) ([0b792ef](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0b792efcab3148f7759aff2fab0afe3e4e7ac763))
* **i18n:** update Japanese translation (Jason) ([0e2dbe1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0e2dbe1f3375c9b9e3f92d8a15af15db83afb50c))
* **i18n:** update Korean translation (Jason) ([8c69d8c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8c69d8c93233f7eeb8ac6021007b2ab8816c2d6d))
* **i18n:** update Portuguese (Brazil) translation (Jason) ([26f3dd5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/26f3dd5f2b9188d640f9923378d72032a5c97f5e))
* **i18n:** update Russian translation (Jason) ([e0bb75d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e0bb75d6516972aee7f055a6061c4db01077c84b))
* **i18n:** update Slovak translation (Jason) ([db1dcaf](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/db1dcafcad9937a7fdf4fbf9c708c6e48c44e164))
* **i18n:** update Spanish translation (Jason) ([dd22a4f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dd22a4fe73551e8e44d9da0226085018ae85f4b4))
* **i18n:** update translation files ([@weblate](https://github.com/weblate)) ([42908e7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/42908e751a90af31eaf84d5549a2c941e05e79cd))
* **i18n:** update translation files ([@weblate](https://github.com/weblate)) ([415d16e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/415d16e068e5def624c3e7c6dad05c43659739ea))
* **i18n:** update translations from Weblate ([#2620](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2620)) ([@hosted-weblate](https://github.com/hosted-weblate)[bot]) ([80aaf0b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/80aaf0b39f21f3df445b2f5f0fd921d760383213))
* inherit parent device area for child devices ([#2585](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2585)) (@JayChauhan2) ([b12acea](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b12acea0ac8a9ee8ff94bbcd76f39666cbf1e982))
* **integration:** call close done callback once (@BalderSKY) ([3695585](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3695585c733d5743f06bb6a1564efebacf258b2a)), refs [#2439](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2439)
* **integration:** guard every registration against reload, unload and close ([@zachowj](https://github.com/zachowj)) ([9bee269](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9bee26989a0960f10a9d333142f09775e3e6b90f))
* **integration:** release statuses on node close and replay the last outcome ([@zachowj](https://github.com/zachowj)) ([79a838d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/79a838d06f8957716de1d20977ad1e1fb5156d32))
* **integration:** replay no registration result after node close ([@zachowj](https://github.com/zachowj)) ([fd9ca37](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fd9ca3787a5b3ffc8841437c515d87f9d6b3a006))
* **jsonata:** use an entity's own area in $areaEntities (@Swamp-Ig) ([744c61c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/744c61c264039e35c3aac3dd7b6946c296e18fc6))
* keep node settings when the editor converts a node ([@zachowj](https://github.com/zachowj)) ([12fd6c4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/12fd6c4107d5ef418e4e9e5444dcd69d4272e36e))
* list no upgrade notice for entity ID checks that can't differ ([@zachowj](https://github.com/zachowj)) ([d7973ff](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d7973ff36c7068352b6f968f86d96e523d66d453))
* pass entity removals on to events: all ([@zachowj](https://github.com/zachowj)) ([608a22c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/608a22c3c5b1a28ae871d660358e7009fb50cbda))
* **poll-state:** poll at most once a second (@Swamp-Ig) ([ee79c17](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ee79c17473dd388aa0d714df144df1949dc694dd)), refs [#2381](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2381)
* refuse to connect to Home Assistant older than 2024.3 ([@zachowj](https://github.com/zachowj)) ([9fb3b6e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9fb3b6eae30c9529e23f7a59486ca01d32453124))
* remove the connection error listener when a node closes (@Swamp-Ig) ([9eab574](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9eab574ed07aaa1534f713059f7e85fe671ab5bc))
* **render-template:** dispose Monaco editor before destroying it ([#2584](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2584)) (@BalderSKY) ([f92a71a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f92a71a8a024b593ff94170b89f65f96815d3456))
* require Node.js 22 again instead of 22.24 ([@zachowj](https://github.com/zachowj)) ([12994b0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/12994b04e550d5042d7f3e6672df9e758f748472)), refs [#2606](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2606)
* **routes:** log device actions errors under routes namespace (@BalderSKY) ([546b372](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/546b372de6c27e4b9b540de1f5604a95587ef8f6)), refs [#2440](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2440)
* **routes:** require flows.write for issues/hidden and discover admin routes ([#2307](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2307)) ([@zachowj](https://github.com/zachowj)) ([16b0401](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/16b04017cdef04f995f2fcb2b14e33b47a137628)), refs [#2305](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2305)
* **sensor:** run a node saved without a mode in set mode ([@zachowj](https://github.com/zachowj)) ([6fd77b4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6fd77b4bece81d5b6aa2410fb8b6a71b4b6f7fb6))
* **sensor:** show set mode on a node saved without a mode ([@zachowj](https://github.com/zachowj)) ([eca9d90](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/eca9d90cf6ff3b089818ca1250bd85e5eb5eeb24))
* **sentence:** show the timeout only for a dynamic trigger response ([@zachowj](https://github.com/zachowj)) ([9fe30c1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9fe30c1f99a6490f5db3efd64c17b9d78ae472b0))
* stop sentences, device triggers and webhooks subscribing twice after quick reloads (@Swamp-Ig) ([9570743](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/957074394b3ade06c9d7dea950e6cfa1a467b9ab))
* **storybook:** load JSONata parser for expression stories (@BalderSKY) ([5f2c214](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5f2c214ad6d75f590809a9768e62ec7c3b3f36f8))
* **time:** fail a number property as an invalid date instead of crashing (@Swamp-Ig) ([9f9adc5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9f9adc56e1fd316c01f5b6fc7a38dfe1a0846e20))
* **time:** send a time in the current second straight away and fire one-off dates once (@Swamp-Ig) ([a5bc0cd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a5bc0cd70bbdc12dded15b6e5eee717da7405515)), refs [#1789](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1789)
* **time:** stop sending an empty state change to other nodes at startup ([@zachowj](https://github.com/zachowj)) ([ad489eb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ad489ebfba36f00652eef39207b098bb79658bc5))
* **trigger-state:** handle blank, repeated and invalid entities ([@zachowj](https://github.com/zachowj)) ([877d825](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/877d825e0aecb32ebb5593e815204d8c095cd571))
* use existing locale keys for error statuses (@Beehtrix) ([c004c84](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c004c84a274deff285bce84be05b1e03571de64b))
* **value-entities:** ignore hidden set settings in get and listen modes ([@zachowj](https://github.com/zachowj)) ([6a13686](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6a1368682560f7195b2a01479291b8a950da2794))
* **value-entities:** use each node's own mode_not_supported error key ([@zachowj](https://github.com/zachowj)) ([393d966](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/393d9664f70dc50dbaa4ad4e41c7707a5bee7ad6))
* **wait-until:** correct misspelled homeassistant status key (@TariQMah) ([602faea](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/602faeabac420ece22489e77d2aed320be6a7dff))
* **wait-until:** end an input once when checking current state fails (@BalderSKY) ([5ea9adb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5ea9adb9aa1422f7f0ee61dda9fc07b9a6e9289b))
* **wait-until:** keep reporting connection errors after the first input ([@zachowj](https://github.com/zachowj)) ([dd047c9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dd047c9dbfbd9d48799a53b9347c052c7095e3ff))
* **wait-until:** use the current input's entities to match and check states ([@zachowj](https://github.com/zachowj)) ([ae9a2f2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ae9a2f209360c2f3dfd60ee58cfedcace6c9c9b5))
* **webhook:** generate webhook IDs with crypto.getRandomValues ([@zachowj](https://github.com/zachowj)) ([f0fba95](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f0fba950a27a1fd098a329b7d2725a90d9ead21a))
* **webhook:** say whether copying the URL worked ([@zachowj](https://github.com/zachowj)) ([7852f33](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7852f33a0bc69513344356deedcbd32f01ad4143))
* **websocket:** drop stale Ready listeners before reconnect (@BalderSKY) ([4fb81f7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4fb81f71781ce65101c70540760b6d30eb1b55fe))
* **websocket:** run overlapping subscribeEvents() calls one at a time (@Swamp-Ig) ([080f81d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/080f81d236b3e9ee7c938497a54967f93bf010dc))


### Performance Improvements

* **get-entities:** make searches faster ([@zachowj](https://github.com/zachowj)) ([1015919](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/101591984f9269c8f10f1dd2718502d52c814d02))
* update entity state cache incrementally ([#2499](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2499)) ([@meks007](https://github.com/meks007)) ([ff7ef2b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ff7ef2bf953f57439d54e5b0793b31a05c569bf8))


### Documentation

* **action:** fix the broken Mustache Templates link ([@zachowj](https://github.com/zachowj)) ([95137e7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/95137e73d2fe1802a3ae84cd604b860325435c8f))
* add coding standards and the ADR 0001 scope ([#2306](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2306)) ([@zachowj](https://github.com/zachowj)) ([fee9a13](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fee9a1324710f06f5d68d74a066dd73a90552801))
* add rules for data-i18n text and user-visible changes ([@zachowj](https://github.com/zachowj)) ([8ef1dc2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8ef1dc2f6502b0aa11bcc1f5550daf6cd4c6f1f0))
* add the missing breaking changes for 1.0 ([@zachowj](https://github.com/zachowj)) ([6f67b8d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6f67b8daad208dbfb9b5d3662c9d5b175120322a)), refs [#2505](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2505)
* **adr:** add value entity default and values object decisions ([@zachowj](https://github.com/zachowj)) ([ae19267](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ae19267e654fa49ed6922d851219b738958a2d6a))
* **adr:** give each ADR its own number ([#2568](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2568)) ([@zachowj](https://github.com/zachowj)) ([a2cb746](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a2cb7460458c2dc8e2599c8f72306d17ab6532da))
* **adr:** send values and payload together in entity_sync ([@zachowj](https://github.com/zachowj)) ([db4d220](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/db4d2205360bf3bb8e8787759d3c171f835a624c))
* ask contributors to claim issues before starting work ([@zachowj](https://github.com/zachowj)) ([1731f58](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1731f5878f81e84195aed3313f6f75f1687d1b20))
* breaking an alpha or beta node is not a major release ([@zachowj](https://github.com/zachowj)) ([7b7ece8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7b7ece85afd1296a22e9cf7171fd2d126590d817))
* **config-server:** note the CPU cost of the global context store ([@zachowj](https://github.com/zachowj)) ([43fa924](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/43fa9240371419e56ee392a6e30a828ae89d881b))
* **cookbook:** rebuild the actionable notification subflow for Android and iOS ([@zachowj](https://github.com/zachowj)) ([0966bc9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0966bc9fd93995e655ab9920d9f68931c0be5f9b))
* cover update config reset and diagnostics in integration 6.0.0 (@Swamp-Ig) ([222660f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/222660f3ba91d6037b919607e5a637dd614f7eae))
* cover upgrades from 0.80 on the Breaking Changes page ([@zachowj](https://github.com/zachowj)) ([e0772f8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e0772f8b120b2ba5878483d2f6fae1380c9b7e0a)), refs [#2607](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2607)
* describe components in their doc comments only ([@zachowj](https://github.com/zachowj)) ([2f7103b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2f7103bdea303f40a3afd7111ff8ebb1b49dcc1e))
* describe which versions are supported ([@zachowj](https://github.com/zachowj)) ([3e263cc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3e263ccf67a99e8b0d71ca2659057f2e6cf26b8b)), refs [#2513](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2513)
* **entity:** say the Entity node stub stays in 1.0 ([@zachowj](https://github.com/zachowj)) ([9904371](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9904371de53115262a7face5c84e01cae166cce4)), refs [#2505](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2505)
* explain how squash and rebase merges use PR titles ([@zachowj](https://github.com/zachowj)) ([9d1cca6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9d1cca651bb494a4b1d9a9d1e1994d103c88b995))
* explain how to correct and add translations ([@zachowj](https://github.com/zachowj)) ([f52c434](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f52c4341041d26bd2489a298d781834ea4be5b89))
* explain how to fix flows that don't import correctly ([@zachowj](https://github.com/zachowj)) ([a96909f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a96909feb8e144fce5a6a1567bc2ae33ca9ca41d))
* **fire-event:** describe the node as it works since 0.14.0 (@Swamp-Ig) ([796bf28](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/796bf28a151cb1bf98b98343ab49169f7ce61778)), refs [#2358](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2358)
* keep AI co-authors off the contributor lists ([@zachowj](https://github.com/zachowj)) ([db8fec5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/db8fec5f4b3cebc769b2d43a6c77e6d80e7459b7))
* merge AI instructions into AGENTS.md ([@zachowj](https://github.com/zachowj)) ([c63fe9f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c63fe9f44871376f9614fe82662ecc192560d951))
* move the patch coverage check next to the pull request steps ([@zachowj](https://github.com/zachowj)) ([5d32008](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5d32008f214c2c26f7e745c4c41e949025e9071d))
* point codecov badge link at main branch ([@zachowj](https://github.com/zachowj)) ([9b1fba5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9b1fba56b4f10ec13349707e7c14657255407c9c))
* point coverage badge at main branch ([@zachowj](https://github.com/zachowj)) ([61dcddc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/61dcddc35c53bfd14ea029558e5a5d0958261d95))
* pull the integration docs from hass-node-red ([#2352](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2352)) ([@zachowj](https://github.com/zachowj)) ([1e41a53](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1e41a531c9a178325593827b8d290ed7f7ebb6c8))
* record that the wire protocol grows by advertised features ([@zachowj](https://github.com/zachowj)) ([6c0e4a9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6c0e4a9b82150a550608f2921b89ba1099beb926))
* rename the Custom Integration labels to Integration ([@zachowj](https://github.com/zachowj)) ([be9fe08](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/be9fe08d9173aecbe129ddda8cae0d291a35fe04))
* reorganize navigation and URL structure ([#2427](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2427)) ([@zachowj](https://github.com/zachowj)) ([e3b5f97](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e3b5f97907a5ee6baad80e0d65c8a41ebd5425f1))
* replace broken Buy Me a Coffee badge image ([@zachowj](https://github.com/zachowj)) ([9551d18](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9551d182faa241f9e1ce10e9bf09326f265e833f))
* restore the header links on the docs site ([#2302](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2302)) ([@zachowj](https://github.com/zachowj)) ([b55d421](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b55d421f245904a6878424221b6f70035d232055))
* say the editor is translated with Weblate ([@zachowj](https://github.com/zachowj)) ([f5081ba](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f5081ba2806f953f9fee2ce23848b04642d99cb8))
* show the diagnostics button's new stethoscope icon ([@zachowj](https://github.com/zachowj)) ([88ca0fb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/88ca0fb451de192ccb056307123010047f81b573))
* **time:** drop the timestamp example and describe output properties (@Swamp-Ig) ([d726216](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d726216aa12e79396fa7ff90b2da5b7455a63eb4))
* update guide, cookbook and examples for conditions ([@zachowj](https://github.com/zachowj)) ([dfd8008](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dfd80081be30c10fe16a8d7341b94ec95cb2af00))
* **wait-until:** say which payload properties are rejected ([@zachowj](https://github.com/zachowj)) ([e157c76](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e157c760e431b82c86db8370558b7efd2b30bf40))


### Styles

* **editor-components:** tighten target list rows ([@zachowj](https://github.com/zachowj)) ([a34b812](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a34b8125dcd1384f48cb72ad7b1e71bf29578e5c))


### Code Refactoring

* **action:** derive the form from one function ([@zachowj](https://github.com/zachowj)) ([d7589b4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d7589b4cd709db7fe2c17bdf9e982b1e68595be0))
* **action:** look up services in one place ([@zachowj](https://github.com/zachowj)) ([cd35d57](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cd35d57663aa76314a672b46fdfbfef4627ed19c))
* **action:** pass the action and services to the target and pick rules ([@zachowj](https://github.com/zachowj)) ([7f71e90](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7f71e90ecb86b0893b1b654caa331947614df917))
* **action:** remove unreachable catch around onClientReady (@Swamp-Ig) ([3cd3ec7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3cd3ec767eb3b3ccb830f69453974d94d2048d09)), refs [#2421](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2421)
* **action:** remove unreachable non-array target branch (@Swamp-Ig) ([a7e735b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a7e735bb2ca0f87493593099453720464a8ceedf))
* **action:** split action names with parseActionName on the server ([@zachowj](https://github.com/zachowj)) ([5d2c8f1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5d2c8f129396e82dc7da519d61b95b5480c971ee)), refs [#2479](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2479)
* **conditions:** share one table of operators and their value counts ([@zachowj](https://github.com/zachowj)) ([016f772](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/016f7723e1d6eef13f7f85d9b8cfb5aeab6d5afc))
* **editor-components:** export every type a public property uses ([@zachowj](https://github.com/zachowj)) ([d5589c0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d5589c03717778e4826b4131b755915a6fbd7010))
* **editor-components:** move conditions through one tree operation ([@zachowj](https://github.com/zachowj)) ([5969fc4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5969fc42dc8eed15d2e9f9babb25919f17a783d9))
* **editor-components:** read Node-RED tokens through --nrwc ones ([@zachowj](https://github.com/zachowj)) ([db03d7e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/db03d7e27f67aed241a8dda4ed778193883fe6f1))
* **editor-components:** remove unreachable conditions editor code ([@zachowj](https://github.com/zachowj)) ([0fe34f1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0fe34f1ea6af919b297f85061d86b360d810fd2f)), refs [#2438](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2438)
* **editor:** bind output properties through ha.setup ([@zachowj](https://github.com/zachowj)) ([98c899a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/98c899aa0a52ff37ef9682b57e1bc7b72dc6dd20)), refs [#2581](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2581)
* **editor:** build the editor dialogs on a shared component ([@zachowj](https://github.com/zachowj)) ([f15ffef](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f15ffef182416b1ac6ddf0f2986a294f73e08ba4))
* **editor:** build the sidebar and header issue count on components ([@zachowj](https://github.com/zachowj)) ([e2471ad](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e2471adb01b3442131f73da3c41232b554ee8095))
* **editor:** convert the sentence, server and template editors off jQuery ([@zachowj](https://github.com/zachowj)) ([539a7f8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/539a7f84d528e71c8e98269646210cc7e73d8d76))
* **editor:** convert the small editors off jQuery ([@zachowj](https://github.com/zachowj)) ([d1a17d0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d1a17d0aab4e18ad18268d578a9f782ddaa5eb84))
* **editor:** finish taking jQuery out of the editor ([@zachowj](https://github.com/zachowj)) ([85eed8c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/85eed8ce6d2f2add7084c9708d5af7dbceda0077))
* **editor:** keep jQuery behind a small Node-RED wrapper ([@zachowj](https://github.com/zachowj)) ([510f799](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/510f799412b70a8f8df29994c27384adcd7f69bc))
* **editor:** make node editors only wire components ([#2566](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2566)) ([@zachowj](https://github.com/zachowj)) ([0c65e85](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0c65e855a7cbe24914f424ae28838b96a8ca7cac))
* **editor:** move the device fields to ha-ws-device-fields ([@zachowj](https://github.com/zachowj)) ([ee15c0b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ee15c0bffd38f04668222f6a2b8fa95bdad1e83e))
* **editor:** move the entity config form to ha-ws-entity-config-form ([@zachowj](https://github.com/zachowj)) ([b3134ff](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b3134ffc42d64e79cc885e6c6bd0c535b718513a))
* **editor:** move the shared editor code off jQuery ([@zachowj](https://github.com/zachowj)) ([30e021b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/30e021bc8221acf326268b3b4379d7ec55658134))
* **editor:** remove the empty editor/components directory ([@zachowj](https://github.com/zachowj)) ([a7b60b0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a7b60b0c84df252ae2b51136cb5f9fa4b17f910d))
* **editor:** remove the unused If State and deprecated settings code ([@zachowj](https://github.com/zachowj)) ([3acd3ca](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3acd3cad89b34d73d3f8028003f6e49e3a7b246e))
* **editor:** share the field lookup and the show helper ([@zachowj](https://github.com/zachowj)) ([607b6f0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/607b6f076680f2ca8ab0d44c5c64e1ecc8833829))
* **editor:** use lib rows for the node editors' plain fields ([@zachowj](https://github.com/zachowj)) ([29564a7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/29564a72df152726411ee4c736f71eb56ddeb78f))
* **exposed-node:** expose every node through one module ([@zachowj](https://github.com/zachowj)) ([3bbc177](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3bbc17754f256c731c2e0a8165a0677ead6a6ee9))
* **get-entities:** check in group without ComparatorService (@Swamp-Ig) ([5ca3148](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5ca31486c15dc80369c473b141b16b26f2ffea19))
* **integration:** remove unreachable catch when a device config node closes (@Swamp-Ig) ([28b7a46](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/28b7a46226bff4165bea42258d7c90a85bfa8060))
* **migrations:** share the If State comparison converter (@Swamp-Ig) ([7c719b3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7c719b3639f46c909cbb829b90955610773502b8))
* **migrations:** share the If State converter ([@zachowj](https://github.com/zachowj)) ([8ef68cc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8ef68cc4394264131eb100a67b3c3224e95f4c8b))
* move the migrations into a workspace package ([@zachowj](https://github.com/zachowj)) ([f653314](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f65331445519a8cc638f5f1784cb8d8fbb132824))
* remove unreachable code found by [#2405](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2405) (@Swamp-Ig) ([bccb458](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bccb458ce6ca7c3f388fa662fb196f2e152db311))
* **select:** move select onto the shared value entity module ([@zachowj](https://github.com/zachowj)) ([7cf1db2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7cf1db2f44c4ae3970247673a8c019ab43460c97))
* simplify the type override for values sent in a message ([#2325](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2325)) ([@zachowj](https://github.com/zachowj)) ([a17a1e4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a17a1e4a0aa66f7b90f36a6d1a5f1586f9108763)), refs [#2323](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2323)
* **text:** move text onto the shared value entity module ([@zachowj](https://github.com/zachowj)) ([436e62d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/436e62dfd64355a95f76538ceef2506a94e79346))
* **time-entity:** drop the __value__ status workaround (@Swamp-Ig) ([7df3cd9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7df3cd9f3053b025d7490a60d6dcd6023410e8d8)), refs [#2328](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2328)
* **time-entity:** move time-entity onto the shared value entity module ([@zachowj](https://github.com/zachowj)) ([4de885f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4de885f5ebe20333dd91a875ecf798385bf24d31))
* **time-entity:** use TimeEntityOutputController in listen mode (@Swamp-Ig) ([1f9c805](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1f9c8057a08024ab00dccb26a82b7423110b76c1)), refs [#2328](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2328)
* **typed-input:** remove the unreachable conf-types valueLabel and JSONata catch (@Swamp-Ig) ([4f3bbd9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4f3bbd95b2a1578e2a7f05929577381237fd689a))
* **value-entity:** let each node family plug in its own Set ([@zachowj](https://github.com/zachowj)) ([50d9ba5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/50d9ba5a97c4a79c94115ff68cc9695b87e7ad5d))
* **value-entity:** move number onto a shared value entity module ([@zachowj](https://github.com/zachowj)) ([9565cc5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9565cc5fa14518aa241feca3432cf7d0da451ad4))
* **value-entity:** share inputs factory and type the integration narrowly ([@zachowj](https://github.com/zachowj)) ([2d656cc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2d656cc6d4decd24962b6e2b42d18a71dfd97194))


### Tests

* **action:** check the field form against Home Assistant ([@zachowj](https://github.com/zachowj)) ([c1a70f2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c1a70f215611c114be3d0f4e37d195a63417ec3c))
* **action:** cover errors, data merging and env var targets (@Swamp-Ig) ([8d91c14](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8d91c14525ef276d08c1878bc2e7460f319475b6))
* **action:** cover field filtering with input overrides and Data entity_id ([@zachowj](https://github.com/zachowj)) ([95361dd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/95361ddd3ac67ddfe44a1e994e19d849d3f1fa22)), refs [#2478](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2478)
* allow unit tests 20s ([@zachowj](https://github.com/zachowj)) ([6ef947b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6ef947b3a7814f30da8762be48a931934fded39a))
* **api:** cover HTTP methods, data types, JSONata, templates and API errors (@Swamp-Ig) ([4c308ed](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4c308ed90ad7c1ecfa47df7cfe1d01777480abe1))
* assert the stored floors and labels are returned ([@zachowj](https://github.com/zachowj)) ([0697e0c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0697e0cca8713456e8cad7ec643e975e00abf369))
* check the package and the custom integration together ([#2596](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2596)) ([@zachowj](https://github.com/zachowj)) ([9a6bb5f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9a6bb5fd1ff09a8ed9b82596a86aed1584d73af4))
* cover config error status and removed entity in wait until ([@zachowj](https://github.com/zachowj)) ([e6bb42c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e6bb42c10e7ab57bcabf9b97eddc24d7f40bc757))
* cover sendUpdateConfig error wrapping (@Beehtrix) ([f179a38](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f179a3821e2cdcbcf8588f8ab76aee4e69d96a3e))
* cover the entity removal paths ([@zachowj](https://github.com/zachowj)) ([0869c73](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0869c73efb105c79136933eca2e75b537aa61ab2))
* cover the gaps in Websocket.ts ([@zachowj](https://github.com/zachowj)) ([42f6299](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/42f6299caf03204ab0e587cfe842cac0e586e7b9)), refs [#2437](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2437)
* cover the node constructors (@Swamp-Ig) ([daf351f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/daf351f8a7cb85184414a826fafceeed4e4f35dc)), refs [#2421](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2421)
* cover the proofread list of the translation link ([@zachowj](https://github.com/zachowj)) ([636a517](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/636a51750036f2062989e8f64372ae75f45b8050))
* **current-state:** cover the for duration, both outputs and missing entities (@Swamp-Ig) ([b630ce6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b630ce61779914396c6de1341b40c6adcd722ad1))
* **e2e:** shoot config node trays and drop the tray check count ([@zachowj](https://github.com/zachowj)) ([a562c74](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a562c7493640534c58e08aca0e2c109eb6f02347))
* **e2e:** update the mixed tray baseline for tighter target rows ([@zachowj](https://github.com/zachowj)) ([b08b086](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b08b086561d33a927007397cc17c5b5335d09690))
* **editor-components:** aim the not group drag at its list ([@zachowj](https://github.com/zachowj)) ([bd44e42](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bd44e42e06045c795871bcc5cd3cb5d743129df5))
* **editor-components:** cover condition-utils edits and NRTypedInput credential, option and expand handlers ([@zachowj](https://github.com/zachowj)) ([27c91c1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/27c91c18f39a7715c1ec554c64ae9308493d3e6f))
* **editor-components:** cover conditions node editor outputs and small gaps ([@zachowj](https://github.com/zachowj)) ([d7bb19c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d7bb19c70060e3eabde051d76f1fc9b8f82836b2)), refs [#2401](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2401)
* **editor-components:** cover dragging conditions and the conditions editor's fields (@Swamp-Ig) ([0185482](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/01854825fbee3d800050d5ee00c41cc02b13b4af))
* **editor-components:** cover HaConditionsEditor clipboard, insert and path helpers ([@zachowj](https://github.com/zachowj)) ([26fa1b0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/26fa1b0ac00b0637e789e8c8eeb8ada28f14f75f)), refs [#2399](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2399)
* **editor-components:** cover registry selector field controls ([@zachowj](https://github.com/zachowj)) ([cf1929d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cf1929dfe82cb2ccd6f7c574189c43df871f25d4))
* **editor-components:** cover the changed drag handler lines ([@zachowj](https://github.com/zachowj)) ([fb78b98](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fb78b9841cb8695f9fda101beff9ee8afa9fa047))
* **editor-components:** cover the remaining condition value branches ([@zachowj](https://github.com/zachowj)) ([6c2855e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6c2855ef7a9d79b87cc0ac93dfc16fe545f24ea8))
* **editor-components:** cover the suggestion fallbacks ([@zachowj](https://github.com/zachowj)) ([b12e386](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b12e3869a22d333664ee698875a5dba8a4d99c79))
* **editor-components:** cover the typed input's built-in types ([#2428](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2428)) (@Swamp-Ig) ([eae6c9a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/eae6c9a9762f9e8abfaa87993165f6b3332cf36b))
* **editor-components:** keep the drag tests independent of layout (@Swamp-Ig) ([3c6b2f4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3c6b2f4ddb03ab4a30b2aa151e442fe8e73eb0c3))
* **editor-components:** share the sortable list lookup ([@zachowj](https://github.com/zachowj)) ([29c0e5f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/29c0e5fc83e1004bf7ce2721ad30b688ff387dea))
* **editor:** cover the sidebar, its dialogs and the header buttons ([@zachowj](https://github.com/zachowj)) ([d656f11](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d656f11f26c605885f906233de1f42f1e464c98b))
* **editor:** cover the upgrade notice section link ([@zachowj](https://github.com/zachowj)) ([5bcfebd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5bcfebdc07fb581ef23c41a7f336450858947933))
* **events-calendar:** cover EventsCalendarController polling, scheduling, offsets and filters (@Swamp-Ig) ([eacc247](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/eacc2471879a4861b95b33f16ae0902fde5d1c62))
* **events-state:** show the pre-1.0 For switch in the tray screenshot ([@zachowj](https://github.com/zachowj)) ([af1762b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/af1762b474b13221b04a01175cb20a2be384c4bb))
* **events-state:** update the mixed tray baseline for tighter condition labels ([@zachowj](https://github.com/zachowj)) ([8e5a75c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8e5a75ca27b56dd8d1040ba72bbb428b976e5d30))
* **expose-as:** cover ExposeAsMixin output paths, enabling and closing (@Swamp-Ig) ([890643f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/890643fee34f07227dba2321f7247d236f6bc27d))
* **fire-event:** cover FireEventController event type, data sources and failures (@Swamp-Ig) ([14ba0f0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/14ba0f0887d4ebad50be0d3cd71c8661e4dca9c6))
* **get-entities:** cover GetEntitiesController rules and output types (@Swamp-Ig) ([dc0c9c2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dc0c9c2236132a3dd540ff64b8d35cbbb7b9c14a))
* **get-history:** cover relative times, date ranges, output types and empty results (@Swamp-Ig) ([ce659ac](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ce659aca969cf85149abb6f3c0696785eaa060dc))
* **helpers:** cover error paths and diagnostics ([@zachowj](https://github.com/zachowj)) ([158974c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/158974c55a2f335046c19e7fa3d96bacacbda500)), refs [#2422](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2422)
* **homeassistant:** cover area, device, entity, floor and label registry updates ([@zachowj](https://github.com/zachowj)) ([0781dec](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0781dec035bc7238d5d0bf353d0b5e511444c1fd))
* **homeassistant:** cover client creation from credentials and closing ([@zachowj](https://github.com/zachowj)) ([47bcc54](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/47bcc545793847dd9977d59e618c5b42b840b0cb)), refs [#2386](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2386)
* **homeassistant:** cover createSocket auth failures, retrying and reconnecting ([@zachowj](https://github.com/zachowj)) ([380023c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/380023cbb0f4f4758a924cc40c66def99faa78e8)), refs [#2388](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2388)
* **http:** cover request errors and getHistory parameters ([@zachowj](https://github.com/zachowj)) ([e25db3c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e25db3caede73f8a2d6e38d7f482b66de1af8627)), refs [#2387](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2387)
* **index:** cover entry point node registration ([@zachowj](https://github.com/zachowj)) ([5d025ce](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5d025ce991c10600cf01eb4b78e18b9fff74d3d2))
* **integration:** cover a registration rejected without an error object ([@zachowj](https://github.com/zachowj)) ([23e943c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/23e943c9870cad9686e7d1039e4dff0a00bdb72a))
* **integration:** cover entity registration, close handlers and messages from Home Assistant (@Swamp-Ig) ([31c2c88](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/31c2c88e6c02fea9270e4ccc1fd209396ae340b5))
* **issue-check:** cover zone, current-state, get-history and poll-state checks ([@zachowj](https://github.com/zachowj)) ([bcee59d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bcee59d1f29072c305178bcb69fd75bc94cfa006))
* **issue-service:** cover deploys, periodic checks, listeners and getInvalidIds ([#2436](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2436)) (@Swamp-Ig) ([4062eea](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4062eeae99c59851fa86fa9225c231fb6b1dbf99))
* **issue-service:** cover getInvalidIds for every issue type ([@zachowj](https://github.com/zachowj)) ([2be2aec](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2be2aece7a34a38279d655eddeed0e1979fd5e77))
* measure Node-RED CPU spent on state updates per git ref ([@zachowj](https://github.com/zachowj)) ([d0e035c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d0e035c9a660d004dc616529beee8621dec171df))
* **migrations:** cover entity-config, binary-sensor and sensor migrations ([@zachowj](https://github.com/zachowj)) ([b719db7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b719db7458a36a44d38a5c194180135604d9c64e))
* **migrations:** cover number, select, text, events-calendar and switch migrations ([@zachowj](https://github.com/zachowj)) ([98af43f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/98af43f1feb004d94fd3dc9314d84f644df7502b))
* **poll-state:** cover intervals, output on changed, missing entities and close (@Swamp-Ig) ([d408512](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d408512b16c29517f8af5e817692cc402e55af22))
* read message properties as Node-RED does ([@zachowj](https://github.com/zachowj)) ([da831d5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/da831d517d0f1adc85422f03a0fb0ee089e1851d))
* **render-template:** cover rendering, result locations and template errors (@Swamp-Ig) ([0b4454b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0b4454b831666f513b8a0558ad2cb2657c01a225))
* **routes:** cover the editor's HTTP endpoints besides the context store ([@zachowj](https://github.com/zachowj)) ([e13fe02](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e13fe02c308d39da2e63dcd44e56122f372469ec)), refs [#2390](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2390)
* **routes:** cover validation when saving the context store (@Swamp-Ig) ([0b38d77](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0b38d77c8ab6c72d0485b269508c2bef8cbe947c))
* run one browser suite at a time on a machine ([@zachowj](https://github.com/zachowj)) ([3f2de3f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3f2de3fef2b67e8d97d178e7b41155bec49ca62c))
* run the real event handler in the state benchmark again ([@zachowj](https://github.com/zachowj)) ([b6d6450](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b6d645074428c57a18d316b72daa39d14390dc0a))
* **sentence:** cover the response sent back and the output (@Swamp-Ig) ([fb34baa](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fb34baa41badca3e595d155d9ec935a5330f35c3))
* **storybook:** load JSONata parser for expression stories ([#2486](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2486)) (@BalderSKY) ([5f2c214](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5f2c214ad6d75f590809a9768e62ec7c3b3f36f8))
* **switch:** cover SwitchController outputs, enable input, state changes and triggers (@Swamp-Ig) ([6e76978](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6e76978756ec2fb4d96d495a8fcce514552e3f93))
* **time:** cover TimeController formats, offsets, repeat days and past dates (@Swamp-Ig) ([b10cb76](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b10cb764295fd52e4e96bee56a315fb848eb23bb))
* **value-entity:** cover the node factory and non-numeric limits ([@zachowj](https://github.com/zachowj)) ([a31267f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a31267f1612084990ac61f5c38b694912d246e75))
* **websocket:** cover heartbeat missed-pong reconnect and stop ([@zachowj](https://github.com/zachowj)) ([dd1cd26](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dd1cd26fb5d0b7b3246c0d908bd674846aae5bbe))
* **websocket:** cover reconnecting, and states and registries after a reconnect ([@zachowj](https://github.com/zachowj)) ([c724688](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c724688bf5ee48946bf53bc566304e3d8620f4aa))
* **websocket:** cover stale states and registry updates after a reconnect ([@zachowj](https://github.com/zachowj)) ([1c1349f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1c1349f393f613e8db3a8920596ec4fca74d2f51))
* **websocket:** cover subscribeEvents switching and when registries count as loaded (@Swamp-Ig) ([d85c80d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d85c80ddab9eb1f7dc4a3db7327d5acd162f011c))


### Build System

* check commit messages the way release-please reads them ([@zachowj](https://github.com/zachowj)) ([d618a00](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d618a004a484b86cdc24274b5cde25fed60f24f2))
* type-check all source code in lint ([@zachowj](https://github.com/zachowj)) ([32cb89b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/32cb89b7474cbfae50bca34de3f44bf4ae4a4c1e))


### Continuous Integration

* add /take, /assign-me and /sub issue commands ([#2319](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2319)) ([@zachowj](https://github.com/zachowj)) ([01c6ae6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/01c6ae677ec82c68abc53266a03d0c940697a66f))
* add a pull request template and check PR titles ([@zachowj](https://github.com/zachowj)) ([e61b6c3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e61b6c3ad6e4a410ed502431a0b0dec5b7766fd4))
* add codecov config, badge and coverage include filter ([@zachowj](https://github.com/zachowj)) ([c2dda2e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c2dda2ea666bc280c871b6797ffd4bc8f4ceb250))
* add New Contributors to release notes ([@zachowj](https://github.com/zachowj)) ([9e34da9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9e34da92d7489176ba587dce4d813d06bddddcc0))
* add one summary check for the test matrix ([@zachowj](https://github.com/zachowj)) ([a58dbe0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a58dbe0236f910a6412eaaaa45a2d5841b1f9b64))
* build beta releases as a tgz on a GitHub pre-release ([#2320](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2320)) ([@zachowj](https://github.com/zachowj)) ([2a97f1b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2a97f1bb7e3e7e762005e664118a0c4893198727))
* count editor-components coverage in Codecov (@Swamp-Ig) ([25f9266](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/25f9266abed2224d571c16d440574f5d4c319239))
* leave editor-components out of the root coverage run (@Swamp-Ig) ([be7e057](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/be7e057cf205fad0773b40215736d3123e7f50ef))
* leave the editor out of Codecov and show the project total in the PR comment (@Swamp-Ig) ([f3212c9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f3212c9688c493290ee0e42f303132919bad90a4))
* only comment on PRs when coverage drops or the patch is uncovered ([@zachowj](https://github.com/zachowj)) ([f620697](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f620697aa86e54f0ac895c70b163a716065d8360))
* rename waiting-for-response label to needs-info ([#2310](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2310)) ([@zachowj](https://github.com/zachowj)) ([60c49c4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/60c49c404ccba9e0c20c29f5e9e1a22aee69015f))
* **renovate:** keep the js-yaml 3.x override below v4 ([@zachowj](https://github.com/zachowj)) ([efe3565](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/efe3565d54bfe7f93692160e165c659aa662af8f))
* split the other editor e2e specs into two shards ([@zachowj](https://github.com/zachowj)) ([7eabb5b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7eabb5bfcf60d5a4e4c69c5245e1f161dec27391))
* upload editor-components coverage to Codecov ([@zachowj](https://github.com/zachowj)) ([f8e415c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f8e415c3307aad07f53264bca9c86513de7e4d7d))
* upload test coverage to Codecov ([@zachowj](https://github.com/zachowj)) ([11e64a5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/11e64a5be7f04a8d5973ef58ae01bc7b272cf410))
* upload test results to Codecov Test Analytics ([#2434](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2434)) ([@zachowj](https://github.com/zachowj)) ([edbeafb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/edbeafb705e77813a73251154d3e9b25b875e871))
* upload test results with codecov-action ([@zachowj](https://github.com/zachowj)) ([4be6fd5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4be6fd57615ad4d8598aff3ce3a7e32061343330))
* use the shared PR title check from hass-node-red ([@zachowj](https://github.com/zachowj)) ([deec2aa](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/deec2aafc0b46fdbebad0cd8149bd4d0328f29b5))
* version betas like release-please and add backup steps ([#2321](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2321)) ([@zachowj](https://github.com/zachowj)) ([6258645](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6258645dd022a714c70df10077d9bd79a37b284c))


### Miscellaneous Chores

* **build:** await minify for html-minifier 5 ([@zachowj](https://github.com/zachowj)) ([667a1c6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/667a1c64085febf3d6540639ecb40bcaf7aa5601))
* **deps:** patch vulnerable dev dependencies and fix the docs build ([@zachowj](https://github.com/zachowj)) ([578426f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/578426f39a2498a710beca58ef6d000e9ed120c5))
* **deps:** update dependency @chromatic-com/storybook to ^5.6.2 ([#2534](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2534)) ([@renovate](https://github.com/renovate)[bot]) ([2119096](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/21190967765a16d5d062a76dd343d9a530f667a9))
* **deps:** update dependency @vitest/eslint-plugin to ^1.6.29 ([#2546](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2546)) ([@renovate](https://github.com/renovate)[bot]) ([d2befdf](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d2befdf9cad662e324ec4e34b471a6df7e3493e1))
* **deps:** update dependency axios to v1.22.0 [security] ([@renovate](https://github.com/renovate)[bot]) ([f3e82a4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f3e82a4eaee05237f621acf46dd3c7aadf8a85ad))
* **deps:** update dependency eslint-plugin-import-x to ^4.20.3 ([#2342](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2342)) ([@renovate](https://github.com/renovate)[bot]) ([503b6e8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/503b6e8c71538335861d330cef5d29da404c18d6))
* **deps:** update dependency eslint-plugin-import-x to ^4.20.4 ([#2535](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2535)) ([@renovate](https://github.com/renovate)[bot]) ([01099fd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/01099fdb630d2e60f5383b178f33a68090388867))
* **deps:** update dependency flatted@&lt;3.4.2 to ^3.6.1 ([@renovate](https://github.com/renovate)[bot]) ([70d542a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/70d542a40fa7b4be663e4349402d16205d9fe91a))
* **deps:** update dependency globals to ^17.15.1 ([#2536](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2536)) ([@renovate](https://github.com/renovate)[bot]) ([c87cdaf](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c87cdafc5c7bac01c2a504d2aab6f7771eaafb84))
* **deps:** update dependency html-minifier to v5 [security] ([@renovate](https://github.com/renovate)[bot]) ([67fa22a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/67fa22a331ccafa6a45c14f7d575172bdca28e18))
* **deps:** update dependency ip-address@&gt;=10 &lt;10.7.1 to ^10.7.8 ([@renovate](https://github.com/renovate)[bot]) ([5026a84](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5026a84e4f43c380bf1da1a5c865ce8fc712e974))
* **deps:** update dependency js-yaml@&gt;=3 &lt;3.15.2 to v5 [security] ([@renovate](https://github.com/renovate)[bot]) ([e265b1c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e265b1c98b942f366806b7559240d5a41d166d3a))
* **deps:** update dependency lint-staged to ^17.7.0 ([#2357](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2357)) ([@renovate](https://github.com/renovate)[bot]) ([5d2576d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5d2576db23a244cf8b4d94ffde392c8f3a9b7015))
* **deps:** update dependency lint-staged to ^17.7.1 ([#2540](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2540)) ([@renovate](https://github.com/renovate)[bot]) ([454dad1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/454dad12733a28d097881e1c37145e30bf16eb68))
* **deps:** update dependency markdown-it to ^14.3.4 ([#2343](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2343)) ([@renovate](https://github.com/renovate)[bot]) ([e12058e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e12058e7f78960931d5b75f01927660920e81aef))
* **deps:** update dependency markdown-it to ^14.4.0 ([#2541](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2541)) ([@renovate](https://github.com/renovate)[bot]) ([9fb2975](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9fb297571594f716ed0b6b85a81f886fc299f11f))
* **deps:** update dependency node-red to ^5.0.11 ([#2345](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2345)) ([@renovate](https://github.com/renovate)[bot]) ([abf91ed](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/abf91ed0c5b371bf236e01a91a80b53d380deb07))
* **deps:** update dependency node-red to ^5.0.12 ([#2373](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2373)) ([@renovate](https://github.com/renovate)[bot]) ([1ed8ca1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1ed8ca1bc3f9a5e97465ae90cd5845c3909bf239))
* **deps:** update dependency prettier to ^3.10.3 ([#2359](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2359)) ([@renovate](https://github.com/renovate)[bot]) ([7cef685](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7cef685e97c476a7beb10926d16d561e41b56432))
* **deps:** update dependency qs@&gt;=6 &lt;6.16.1 to ^6.17.2 ([@renovate](https://github.com/renovate)[bot]) ([d34b785](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d34b7853c749774228816fcc97346c4cdff456b7))
* **deps:** update dependency rollup@&gt;=4 &lt;4.59.0 to ^4.71.1 ([@renovate](https://github.com/renovate)[bot]) ([dad8ea7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dad8ea7044d26875df3ea6657fc8acf0f8cbefaf))
* **deps:** update dependency sass to ^1.109.0 ([#2367](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2367)) ([@renovate](https://github.com/renovate)[bot]) ([9fdccdd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9fdccdde0b0135493a37754b6d75d1b1723bbd71))
* **deps:** update dependency socket.io-parser@&gt;=4 &lt;4.2.7 to ^4.2.8 ([@renovate](https://github.com/renovate)[bot]) ([ebf4c9d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ebf4c9d08134fd82a1ee0b35e2e79f92f2a8dc0e))
* **deps:** update dependency source-map-js@&gt;=1 &lt;1.2.2 to ^1.3.0 ([@renovate](https://github.com/renovate)[bot]) ([c078881](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c078881ccc1709b00e50c870ed2b17e559df8cb7))
* **deps:** update dependency tar@&gt;=7 &lt;7.5.24 to ^8.1.10 ([@renovate](https://github.com/renovate)[bot]) ([25af49a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/25af49a3dd83c2aa2d91a565a0138463cd7fe247))
* **deps:** update dependency tar@&gt;=7 &lt;7.5.24 to ^8.1.9 ([@renovate](https://github.com/renovate)[bot]) ([5ed1d5f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5ed1d5f08da80b524edf673ca5da683d583da595))
* **deps:** update dependency tar@&gt;=7 &lt;7.5.24 to ^8.2.1 ([@renovate](https://github.com/renovate)[bot]) ([b7858a7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b7858a755bfec4042b0650db98b0532fc902e800))
* **deps:** update dependency typescript-eslint to ^8.77.0 ([#2547](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2547)) ([@renovate](https://github.com/renovate)[bot]) ([dd8e4a7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dd8e4a794d177c3ea0529e4e97a39e733b164826))
* **deps:** update dependency vue to ^3.5.48 ([#2353](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2353)) ([@renovate](https://github.com/renovate)[bot]) ([82c0172](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/82c017244447c67d682efe090e01355b91955ce4))
* **deps:** update dependency ws@&gt;=8 &lt;8.21.0 to ^8.23.4 ([@renovate](https://github.com/renovate)[bot]) ([ce5cd5c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ce5cd5cdb7bed53e21910faa2fb0ea0d62909c5f))
* **deps:** update node.js to &gt;=22.24.0 ([@renovate](https://github.com/renovate)[bot]) ([258e2dc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/258e2dca044cc1cc9eea525f8871f86634abdaea))
* **deps:** update playwright monorepo to ^1.66.1 ([#2347](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2347)) ([@renovate](https://github.com/renovate)[bot]) ([080fa0b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/080fa0b6cf3cd5a5948b1a2d0dd5a473658d9f42))
* **deps:** update pnpm to v12.31.0 ([@renovate](https://github.com/renovate)[bot]) ([715fca4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/715fca48d676b45dd1ae3d1a8dea48194028cd95))
* **deps:** update storybook monorepo to ^11.0.7 ([#2348](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2348)) ([@renovate](https://github.com/renovate)[bot]) ([4f67a6b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4f67a6bb25bb0294493d739fea892ad0bad8ff2a))
* **deps:** update storybook monorepo to ^11.1.0 ([#2552](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2552)) ([@renovate](https://github.com/renovate)[bot]) ([a795407](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a795407650433e3d786433bf5ce7ecfd757e7ba9))
* **e2e:** show more of the editor in tray shots ([#2561](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2561)) ([@zachowj](https://github.com/zachowj)) ([539a121](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/539a121a213614716ed4fd4154db9701753f7fbb))
* **editor-components:** commit storybook.lock ([@zachowj](https://github.com/zachowj)) ([af1e4fc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/af1e4fcf941e40924c0f07657cafb74c0be99691))
* fail the build on type errors and add tools to test and see the editor ([#2595](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2595)) ([@zachowj](https://github.com/zachowj)) ([b3b4b44](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b3b4b4426d998c6a8fa365c78c3a0ae927957991))
* **i18n:** drop removed keys from the human translations list ([@zachowj](https://github.com/zachowj)) ([a1c6ef0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a1c6ef0ae9d421895a06059c253c07982d73c332))
* ignore a .scratch symlink and handlebars formatting ([@zachowj](https://github.com/zachowj)) ([6f4150c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6f4150ca0efbcee02253c6e92265429491358286))
* list uncovered changed lines before pushing ([@zachowj](https://github.com/zachowj)) ([8c72ccb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8c72ccba6d89446ad9685184968b05cd047c3c6e))
* log test failures, limit e2e workers and tighten coverage ([@zachowj](https://github.com/zachowj)) ([4401f64](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4401f64f42825ae255dc021587f98005814acc3c))
* make the next breaking release 1.0.0 ([@zachowj](https://github.com/zachowj)) ([600f327](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/600f327dbee3323a97ea5ba03c6826788ad2fd80)), refs [#2506](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2506)
* remove @types/node-red Renovate rule ([@zachowj](https://github.com/zachowj)) ([6e6ff20](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6e6ff20b1c9baa53ec4915d72132cbcb377a0601))
* remove @types/node-red Renovate rule ([#2316](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2316)) ([@zachowj](https://github.com/zachowj)) ([4d94f49](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4d94f49d49ae3eebb72a02da1e3e138d6da31c6c))
* remove stale flat and lowdb Renovate rules ([#2314](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2314)) ([@zachowj](https://github.com/zachowj)) ([b13a47b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b13a47b28d617c6fe7847e4eddb0e3cda5cc633d))
* remove unused dev dependencies ([#2317](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2317)) ([@zachowj](https://github.com/zachowj)) ([829eee5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/829eee5ddca61d91f93ed356ef539d7252522ba3))
* remove unused node-red-node-test-helper ([#2315](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2315)) ([@zachowj](https://github.com/zachowj)) ([d632369](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d63236917b16f6a67a78b5195c422040cc62f896))
* remove unused registry, sort and InvalidPropertyValueError modules (@Swamp-Ig) ([c6acf16](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c6acf1676f4df4a7a29da56ecd57f22b396bb0bc)), refs [#2328](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2328)
* remove unused root config files ([@zachowj](https://github.com/zachowj)) ([7c35363](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7c35363b19f010b4e08fd82c1e522338598670cb))
* run editor e2e on a second machine when this one is busy ([@zachowj](https://github.com/zachowj)) ([a267eca](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a267eca5c3109ac9e0316c2b0e28b93124f64bb8))
* run lint-staged on commit and add a tray screenshot script ([#2309](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2309)) ([@zachowj](https://github.com/zachowj)) ([801be08](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/801be08a153c05f76cebca3007ef562ba87b1cc1))
* **scripts:** add --ref to tray-shot and ui-shot ([@zachowj](https://github.com/zachowj)) ([4836d5f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4836d5f1a06e7841edea0c02611615a1f9602fdc))
* show the browser lock wait and frame ui-shot screenshots better ([@zachowj](https://github.com/zachowj)) ([9b32a60](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9b32a60ed633ed12c5c8235784d274293c5cdd07))
* **test:** let two Playwright runs share a worktree ([@zachowj](https://github.com/zachowj)) ([210d569](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/210d569a4ecad0ac2fcb60f6b490edc321db8354))
* upgrade ESLint to 10 ([#2304](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2304)) ([@zachowj](https://github.com/zachowj)) ([3605ef6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3605ef67484a2d62318d16b3f0ec01748bb33ac6))
* upgrade TypeScript to 6.0.3 ([#2308](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2308)) ([@zachowj](https://github.com/zachowj)) ([9659fb4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9659fb4f60b6f3ead9dc66d2365095e6b0446d83))

## [0.89.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.89.0...v0.89.1) (2026-12-17)


### Bug Fixes

* **editor:** make text readable in dark themes ([#2299](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2299)) ([@zachowj](https://github.com/zachowj)) ([7a9724d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7a9724d4dccfefef10d6684b8c15abb219a6ee4e))


### Continuous Integration

* run CI on every push to main ([#2300](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2300)) ([@zachowj](https://github.com/zachowj)) ([8a92294](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8a922944458e57da97f6781c24e05a1987abd4e3))

## [0.89.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.88.0...v0.89.0) (2026-12-16)


### ⚠ BREAKING CHANGES

* **trigger-state:** existing `is` / `is not` + Home Assistant State Boolean rows in trigger-state are migrated to `in` / `not in`, so `is not` rows that always matched now match only when the state isn't one of the configured boolean values. With State Type set to Boolean, rows that compare the state, including `in` / `not in` rows, are migrated to `is` / `is not` `true`, so rows that never or always matched now follow the state.
* **events-state:** events-state's If State and State Type are converted to conditions. A condition's cast, which replaces State Type, is under its three-dot (⋮) menu as "Add cast". `is` with a Home Assistant State Boolean state type now works instead of always being false. A `boolean` state type now reads the state as text, so `on` is false, where any non-empty state was true. "Current state equals previous state" and "For" compare the states without conversion. A condition on a missing state fails, including `is not` and `not in`. `in` and `not in` against looked up text need the whole text to match, ordering operators only compare numbers, `is` against a looked up number compares as numbers, and the `number` cast no longer reads `12 W` as 12.
* **update-config:** the update config node now gives an error for settings that don't fit the entity type, instead of ignoring them

### Features

* **editor:** list the nodes the Update HA Nodes button will migrate ([#2281](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2281)) ([@zachowj](https://github.com/zachowj)) ([eea7ed8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/eea7ed8127205557720df2ab2ea055a2694beaa3))
* **events-state:** delete all conditions from the top group's menu ([#2292](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2292)) ([@zachowj](https://github.com/zachowj)) ([93a16e0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/93a16e0ef4d289a47a5a7bb9acd25ebe179e5f7f))
* **events-state:** replace If State with a condition tree ([#2270](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2270)) ([@zachowj](https://github.com/zachowj)) ([fb41391](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fb413918746ee537a2ce35ee1af3dea5e4c43683))
* **trigger-state:** mark as legacy in favour of events-state ([#2276](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2276)) ([@zachowj](https://github.com/zachowj)) ([e45997b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e45997b52a8e25941df3e24a41d62d34b838f063))
* **update-config:** change number limits, step, mode and unit ([#2235](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2235)) (@Swamp-Ig) ([a42583d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a42583d73af9a4e47bc1a6941b5b7279636725c0))
* **update-config:** keep changes over a reconnect ([#2274](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2274)) (@Swamp-Ig) ([232bad6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/232bad6efa2a552370e8e7c0b76dc402abd70adc))
* **wait-until:** add a timed out output property type ([#2291](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2291)) ([@zachowj](https://github.com/zachowj)) ([dd259b3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dd259b3f1afadfbb80af0aaa062f10b6c7be62c0))


### Bug Fixes

* **deps:** update dependency ws to ^8.23.2 ([#2264](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2264)) ([@renovate](https://github.com/renovate)[bot]) ([61ddb31](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/61ddb3195ad8398ace02027294ff980501ee2092))
* **editor:** don't show "Invalid JSON" for templates or env variables ([#2284](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2284)) ([@zachowj](https://github.com/zachowj)) ([a906695](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a9066955bc24e146c7073cd532a6ee0fccfebdab))
* **editor:** keep a long type name inside the typed input, and fix three wrong version settings ([#2278](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2278)) ([@zachowj](https://github.com/zachowj)) ([93c11c9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/93c11c9c1a32992afacb9241f651c8cc173a42a4))
* **editor:** validate the data field of the action, API and fire-event nodes ([#2283](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2283)) ([@zachowj](https://github.com/zachowj)) ([07a030f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/07a030f7420bc2c0af63a2fe3f8a7d7b5730913b)), refs [#2204](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2204)
* **issues:** keep issues hidden after they resolve ([#2293](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2293)) ([@zachowj](https://github.com/zachowj)) ([a76b2f3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a76b2f37f30781b2dd48c304dd435dce79f0c7c1))
* match HA booleans ignoring case in entity state casts ([#2267](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2267)) ([@zachowj](https://github.com/zachowj)) ([29a1ba1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/29a1ba1a9bc392462d8d446fe09deca4dd444ba5))
* **tag:** drop blank tags and show Required on empty required lists ([#2288](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2288)) ([@zachowj](https://github.com/zachowj)) ([8bdd183](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8bdd183f554b5d1bd3a6605b3f992c6e08e98a8a))
* **trigger-state:** only offer the HA boolean type with in and not in ([#2282](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2282)) ([@zachowj](https://github.com/zachowj)) ([7377f97](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7377f972a5741bf722551322bc768add6aa2a000))


### Documentation

* **adr:** match the editor ADRs to the code ([#2290](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2290)) ([@zachowj](https://github.com/zachowj)) ([bad8a16](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bad8a1645c69bebe1b8ad9630a583b66061a3651))


### Code Refactoring

* add server-side condition evaluator ([#2268](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2268)) ([@zachowj](https://github.com/zachowj)) ([2a6a0d7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2a6a0d78d3040d553283b75cf1bff0866f834c95))
* edit the events-state condition tree in the lib ([#2269](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2269)) ([@zachowj](https://github.com/zachowj)) ([a0df4e6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a0df4e6fd5936e800460ff31425f5a171b203565))
* **trigger-state:** move the editor lists to the Lit components ([#2275](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2275)) ([@zachowj](https://github.com/zachowj)) ([0030f5c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0030f5c2ce5a357783b28e976bb958eb86d6ee0c))


### Build System

* resolve the tsconfig paths on Windows ([#2289](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2289)) ([@ifaizk5](https://github.com/ifaizk5)) ([f9e6c7c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f9e6c7c18e77ca2933f92266303363b2b52af5f5))


### Miscellaneous Chores

* **deps:** update dependency @storybook/addon-a11y to ^11.0.5 ([#2271](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2271)) ([@renovate](https://github.com/renovate)[bot]) ([bf36b52](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bf36b520cd9c2b1f849f0a8df62ab6573d8b7999))
* **deps:** update dependency eslint-config-prettier to ^10.2.0 ([#2265](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2265)) ([@renovate](https://github.com/renovate)[bot]) ([9170d76](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9170d76001855247bf658037d58919e086bd18c0))
* **deps:** update dependency postcss to ^8.5.35 ([#2272](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2272)) ([@renovate](https://github.com/renovate)[bot]) ([c474f97](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c474f973431c147b3a9d2874d315bf3933a616c9))
* move agent docs and ADRs out of docs/ ([#2285](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2285)) ([@zachowj](https://github.com/zachowj)) ([b832758](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b832758141141188640f378828a8dcea3e8e3aee))

## [0.88.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.87.0...v0.88.0) (2026-12-14)


### ⚠ BREAKING CHANGES

* Node.js 20 and Node-RED 3 are no longer supported

### Features

* **config-server:** use shared accordion component ([#2228](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2228)) ([ffc61bf](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ffc61bf7a510bf79e7c4dfe5c2874b36fbe40039))
* **editor-components:** add reusable accordion ([#2227](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2227)) ([e6f162f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e6f162fbb5c2f4a3f99586f43ad6f2114c305ae3))
* **editor:** add the editor components package and shared primitives ([#2207](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2207)) ([3e074c5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3e074c54b34a3544db0eba4e318128fd3d5aa217))
* **editor:** migrate action to lit components ([#2237](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2237)) ([ecd34b2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ecd34b25047335afa6088e296ce46d4f47e814e5))
* **editor:** migrate device to lit components ([#2238](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2238)) ([75c367c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/75c367c55e37dc8769876683aa87af01480a360e))
* **editor:** migrate events-state to lit components ([#2239](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2239)) ([aa0437a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/aa0437adc600c00fbc47f36da5822a796f9ca100))
* **editor:** migrate get-entities to lit components ([#2236](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2236)) ([46f5fb6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/46f5fb67dd491fa5cf3ddaf91fee56522d539ef7))
* **editor:** migrate poll-state and current-state ([#2230](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2230)) ([44d7603](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/44d7603c65364669c5a89b0edb6eb06496d16b84))
* **editor:** migrate sentence, tag, and entity option lists ([#2226](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2226)) ([3ae9208](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3ae9208d1c626c1339ff0482c4be66272d7c3165))
* **editor:** migrate wait-until to lit components ([#2231](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2231)) ([064a16b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/064a16bea31afaddc2729cac7587a5300f2ed651))
* **editor:** move api, events-all, fire-event and render-template onto the editor components ([#2209](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2209)) ([0867589](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0867589e6f0dbf04a6b67b8d9840ca324131f690))
* **editor:** move get-history, time and zone onto the editor components ([#2220](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2220)) ([7d7fe8f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7d7fe8f86a46c7930bb9ea8f4960a3691edefa2d))
* **editor:** move number, select, text and time-entity onto the editor components ([#2219](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2219)) ([5212a1f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5212a1f6686c5fecc9582e4d72332468e42dff69))
* **editor:** move sensor and binary-sensor onto editor components ([#2225](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2225)) ([d3f55d6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d3f55d6d1f125ae74ee029409f86b1dfd343f0a4))
* **editor:** move update-config, webhook, button and switch onto the editor components ([#2217](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2217)) ([e3052de](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e3052decb7cd04359f3caca0838bb16a878f473c))
* **editor:** show Home Assistant's icons in the entity selector ([#2223](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2223)) ([bdf42c4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bdf42c476b7c2c98160a0b47648f1741eb34510d))
* **entity-config:** hide the type once it's set ([#2232](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2232)) ([8650fca](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8650fca5c9247513424847b00001f1d3d4ce7120))
* **events-calendar:** move the editor onto the editor components ([#2208](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2208)) ([bb6945d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bb6945da8da6c24e52cad574a9ac758b087f8250))
* **get-history:** preview regex matches and tidy the entity ID row ([#2262](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2262)) ([c8884c8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c8884c86dcd5b8be2c3625941bef5d7159f4c1c3))


### Bug Fixes

* **api:** ask for a type when a websocket call has no data ([#2216](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2216)) ([432e908](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/432e90856cd5b719afba7e9e5a6b0e8bb28a8a7a))
* **editor:** accept blank data on events: all, fire event and API ([#2215](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2215)) ([ffbae56](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ffbae5643ab799192deff82443bd02adb509eb3c))
* **editor:** allow blank JSON data in the action node ([#2256](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2256)) ([c46f8e9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c46f8e93335461aa90f7b475034e92ca6093e63c))
* **editor:** complete context keys and widen suggestion lists ([#2258](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2258)) ([1649a7a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1649a7a9dbf21471413226f154e139c84ef1b8ab))
* **editor:** draw the editor component icons as SVG so edit trays open smoothly ([#2218](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2218)) ([754527b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/754527b66143b9dbc96fa4075cc28c4970756b5a))
* **editor:** fix the bugs found reviewing the editor components ([#2210](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2210)) ([baa6734](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/baa67346a7ad6f06c35cb9a7a2de4b761b5c333c))
* **editor:** give the pickers one scrollbar, not two ([#2221](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2221)) ([cd2db2f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cd2db2f2fe2b13d437f5ba6cdc76124ab838554e))
* **editor:** show the floor or area under selector names, not the id ([#2257](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2257)) ([62b81cd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/62b81cdccaff037ce2c3e1823c74ee60d824d039))
* **editor:** show the full name and id on hover in the pickers ([#2222](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2222)) ([b0702a9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b0702a9c0c47d0f979fde9f44dc7dc6f61d2b435))
* **editor:** tidy the wait-until tray and target lists ([#2246](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2246)) ([d5efd1d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d5efd1d66ebe2fde9d3510fe552a5f896886a967))
* **editor:** warn once at the top when there is no Home Assistant data ([#2248](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2248)) ([318a5b8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/318a5b88dc890642827c3131b6c38ebb0d89148e))
* **editor:** wrap alert boxes instead of widening the tray ([#2255](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2255)) ([6bcbe1e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6bcbe1ea84f489483fc963fe9bdbdbd9d0d36d49))
* **tag:** show a Refresh label on the refresh button ([#2261](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2261)) ([6fed809](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6fed80943216e0374653e0cfb3a32327ecd9a202))
* **trigger-state:** report missing constraint target entities ([#2224](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2224)) ([dda36cb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dda36cbc11a54d636bfaac5008e324da8be0cf0c))


### Tests

* **e2e:** load the editor once per fixture file in the round-trip check ([#2247](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2247)) ([bfc6997](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bfc699705a8f36f143c6ee43e219dcb588575265))
* **editor:** run the editor tests on Node-RED 5 only ([#2212](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2212)) ([8255707](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/82557070dde7c332a1f26e521ec191690532d679))


### Build System

* drop Node.js 20 and Node-RED 3 from supported versions ([#2211](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2211)) ([70d773e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/70d773e15d610b6d5e58f721fcd754c2ec652d8e))


### Continuous Integration

* announce releases on Discord from GitHub Actions ([#2263](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2263)) ([f3db56a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f3db56a0f474a8f5b0b1f0bde8c848f99df21d98))
* show commit authors in the changelog ([#2214](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2214)) ([97b6d17](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/97b6d1760cfe2dbd6cfc4cc65c9ae91a4637716a))
* stop adding issues to the project board and rename triage to needs-triage ([#2243](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2243)) ([0ab7683](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0ab768356114737021affe0001da087676bc1b37))


### Miscellaneous Chores

* **deps:** update dependency @types/node to ^24.19.5 ([#2233](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2233)) ([ff5f8d3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ff5f8d36415984b3df21ad3e805f782d940f6d60))
* **deps:** update dependency @vuepress/plugin-copy-code to ^2.0.0-rc.144 ([#2234](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2234)) ([913e6d2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/913e6d23cf69be8045e01301a5e044139b4e13af))
* **deps:** update dependency @vuepress/plugin-markdown-include to v2.0.0-rc.144 ([#2240](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2240)) ([e2eeaef](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e2eeaef8a403720f4908495bd12a11c22e91afc9))
* **deps:** update dependency chokidar to ^6.0.1 ([#2241](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2241)) ([14bc6fe](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/14bc6fe3b5138980f37c5f13d8f3019395c93fc0))
* **deps:** update dependency engine.io@&gt;=6 &lt;6.6.7 to ^6.6.13 ([#2244](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2244)) ([e6c931d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e6c931d7209bc6351aa2d273e593d2544e169b04))
* **deps:** update dependency ip-address@&gt;=10 &lt;10.7.1 to ^10.7.7 ([#2245](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2245)) ([ee51845](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ee5184588d112985f64a44ebecffd15bcb0cb039))
* **deps:** update dependency js-yaml@&gt;=3 &lt;3.15.2 to ^3.15.3 ([#2249](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2249)) ([260b77e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/260b77ea2cf362ec24569741b4afc7dc1af006bd))
* **deps:** update dependency js-yaml@&gt;=4 &lt;4.3.2 to ^4.3.3 ([#2250](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2250)) ([7ab9718](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7ab97182f8328f8fbf0a9391319dbefe1e14cc19))
* **deps:** update dependency playwright to ^1.66.0 ([#2251](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2251)) ([8f80784](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8f807844b58a638e1f9e8b9b7a85a0af2ea58779))
* **deps:** update dependency terser@&gt;=5 &lt;5.51.3 to ^5.51.4 ([#2252](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2252)) ([b64d23b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b64d23bd570c596d5d6bfbe23c15a98cad5fed66))
* **deps:** update dependency undici@&gt;=7 &lt;7.30.1 to ^7.30.5 ([#2253](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2253)) ([0bdf5f8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0bdf5f8d95108e862ccfa26680fec29e4c4c4876))
* **deps:** update dependency yargs to ^18.2.1 ([#2254](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2254)) ([748d5df](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/748d5df8757a2799438c10c9c3d2278a0a426934))
* **deps:** update storybook monorepo ([#2259](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2259)) ([2e528eb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2e528ebc0add072594b404485c0ad6b5fafa8ad0))
* **deps:** update vuepress monorepo ([#2260](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2260)) ([14341a8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/14341a8df9dff7566f935f7886bb87ff9992fb1c))

## [0.87.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.86.0...v0.87.0) (2026-12-12)


### Features

* **entity-config:** add optional Entity ID field ([#2200](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2200)) ([8c49d93](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8c49d93a957211d8f187abd8f6164af4fb1642de))


### Bug Fixes

* **editor:** mention creating an entity config in the warning text ([#2201](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2201)) ([b7b3555](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b7b35556ec34bd99e084eaa444ac78d4e3c22a38))
* handle async errors in timers, optional inputs and get mode ([#2199](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2199)) ([efaff68](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/efaff6848f064b246598e9f2c88d7b986b2914ed))
* **poll-state:** skip polling while Home Assistant is not running ([#2197](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2197)) ([b65f1bd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b65f1bd49cd73c0cfc56485887add26f25a70112))
* **webhook:** pass webhook id as triggerId to output properties ([#2195](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2195)) ([9ad3a96](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9ad3a967d34b2e677324d302716521def31f9324))


### Documentation

* **adr:** remove duplicate allowlisted-routes ADR ([#2198](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2198)) ([8725a00](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8725a00cdfdfc4f3056e78d6715f0b893484d059))

## [0.86.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.85.2...v0.86.0) (2026-12-11)


### Features

* **editor:** Home Assistant translations and icons through cached routes ([#2187](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2187)) ([a5cb370](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a5cb370d4d832b72856822c5c16558f9c1ec1a44)), closes [#2182](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2182)
* list array properties without an index in the property dropdown ([#2163](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2163)) ([fdbc3a9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fdbc3a93801c7e54be7f48ada62b7b2e848bb756))


### Bug Fixes

* **device:** restore the saved trigger/action when reopening the editor ([#2181](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2181)) ([e24cb46](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e24cb46fe003b7559a8c2d9cf169b86161bf217c))
* **editor:** name the actual problem in the integration alert ([#2176](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2176)) ([54a367a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/54a367accb7ba4d3e79f86f982f7415b48a02895))
* **events-state:** keep the "for" timer when state changes arrive together ([#2168](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2168)) ([398efd0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/398efd01753dae15ceec40079cb90025d3b2534c)), closes [#1655](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1655)
* **tag:** rename "update tag list" button to "refresh tag list" ([#2162](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2162)) ([821fd44](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/821fd442bd886e1a1e44414d5c1e52849d65c66a))
* **trigger-state:** handle each entity's state changes in arrival order ([#2177](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2177)) ([2ae96ed](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2ae96ed3e78485dde6979109283d3b378caf236c)), closes [#2170](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2170)
* wait for the companion integration during startup ([#2164](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2164)) ([ffa32fc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ffa32fcb69b892b5d40bd4d8612fb639f2cf50d0))
* **wait-until:** complete and keep the replaced wait correctly ([#2179](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2179)) ([0d3cc79](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0d3cc795e56d47ad5c03fa8db6888e9d5a2de6c3))
* **wait-until:** end each input with exactly one outcome ([#2172](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2172)) ([ee9901a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ee9901a784775e87bd1be3b85748c051c5d2b925))


### Performance Improvements

* avoid state snapshots for mustache lookups ([24c9e32](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/24c9e32475a3abbd09ee66f460f22e98372f226a))
* lazily build websocket state snapshots ([0770209](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/07702092ed03a750ce3d06a034330cd7aeb727fd))
* **zone:** look up configured zones directly ([#2158](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2158)) ([436ad04](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/436ad047e4674ed59bb3b0a893bcf2071b62e6b3))


### Documentation

* add CLAUDE.md and refresh Copilot instructions ([39eecc0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/39eecc05d4c6ef073c01d46c4977da7119380788))
* **adr:** editor gets Home Assistant data only through allowlisted routes ([#2186](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2186)) ([2f5298a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2f5298abe8f4ab7176930beaf6b9fb5efcfc1155))


### Code Refactoring

* share one per-entity serial queue between events-state and trigger-state ([#2178](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2178)) ([1ddc730](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1ddc7309e5cbb60d77698647e9c1abd80727d71f))
* **wait-until:** keep each wait's state on one Wait object ([#2180](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2180)) ([bbbc7f3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bbbc7f37b81119fe81421800c622345fc905d534))


### Tests

* **icons:** cover cache clearing, failed calls and lazy @mdi/js loading ([#2190](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2190)) ([414f39a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/414f39abb5859bfd166df089c61781f1f3e33923)), closes [#2185](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2185)


### Continuous Integration

* keep the weekly report issue off the project board ([#2161](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2161)) ([020fb4f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/020fb4f46cbeda5ae7891b39f20bc10262b8399c))
* label new issues for triage and put them in the Triage column ([#2165](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2165)) ([7cf635b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7cf635b01507a3511de861bcfe4346dac24db1d5))
* **project-board:** skip triage for issues already labeled ready-for-agent ([#2189](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2189)) ([24364ae](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/24364ae94ae001c9358a42f18ce15a0fd9e45a3b))
* sync issues to the project board and add weekly report ([#2159](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2159)) ([74b9c5d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/74b9c5dfd885f399b6c4bcdcf34c625ce704a140))


### Miscellaneous Chores

* configure agent skills for this repo ([#2166](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2166)) ([a137f79](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a137f79295062554fa79d873631613509a12e5a4))
* **deps:** update dependency @vuepress/plugin-copy-code to ^2.0.0-rc.143 ([#2152](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2152)) ([c138e10](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c138e1059051ab6684cdc4e304f05607430cb65a))
* **deps:** update dependency @vuepress/plugin-markdown-include to v2.0.0-rc.143 ([#2153](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2153)) ([393fe0f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/393fe0f2a0b880be962e0a73b29111c35b4b03f8))
* **deps:** update dependency lint-staged to ^17.6.3 ([#2147](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2147)) ([42f8211](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/42f8211996c21040804f83b6fdb37dde936d7645))
* **deps:** update dependency node to v24.24.0 ([#2151](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2151)) ([f8a4b3f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f8a4b3f7b88f087b84f9d0b5704b97af8aece4ab))
* **deps:** update dependency postcss to ^8.5.34 ([#2148](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2148)) ([1a29d83](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1a29d83338bce49556161f69213068ed725f9497))
* **deps:** update dependency vue to ^3.5.47 ([#2150](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2150)) ([826159c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/826159cc64ca4cd797107cfd860a94fb46e2045f))

## [0.85.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.85.1...v0.85.2) (2026-12-07)


### Miscellaneous Chores

* **deps:** update dependency @types/jqueryui to ^1.12.26 ([#2144](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2144)) ([f8ad9e6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f8ad9e62180ac84295ead8a904cdc02f94b4e847))
* **deps:** update dependency autoprefixer to ^10.7.1 ([#2145](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2145)) ([6afc864](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6afc864979395eca61257b0fb2f57e7fd3adae70))
* implement migration notification handling and related UI updates ([ccd20cb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ccd20cbf61ddcd7097bf35bf1fd4c26db1372cee))

## [0.85.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.85.0...v0.85.1) (2026-12-07)


### Miscellaneous Chores

* enhance persistence warnings and migration messages in locale and storage button ([59dcfb1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/59dcfb19c7a0238b68ebccdbc813c16604fd53f9))

## [0.85.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.84.0...v0.85.0) (2026-12-05)


### Features

* add setup guide link to storage button and update locale messages ([a6e26b2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a6e26b2ed492c29604fbdea6ff3f1e5904cea3ae))


### Code Refactoring

* remove prismjs plugin and streamline sidebar link handling in VuePress config ([4c2cb14](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4c2cb147fbd7c1d662020badcec004a1ed966c91))

## [0.84.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.83.0...v0.84.0) (2026-12-05)


### ⚠ BREAKING CHANGES

* Entity update failures are now reported as node errors instead of being silently logged. Sensor and binary sensor nodes will enter an error state when Home Assistant rejects an update or the connection is lost. Flows relying on these nodes remaining green after failed updates may need to be updated. Failed updates are no longer stored for automatic resend.

### Features

* add haBooleans support to TypedInputService and update createControllerDependencies ([54310f6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/54310f6c033993800d74403494247d2b1120f39a)), closes [#1933](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1933)
* add StatesUpdated event to ClientEvent enum and update Websocket state handling ([d60905d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d60905d3315c405417e6f9f5b3990fd635b270d8)), closes [#2085](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2085) [#1908](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1908)
* enhance label filtering logic in GetEntitiesController and add integration tests ([d3972da](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d3972daab7c7c0a6ae8216024c6c9dd35c1d2951)), closes [#2004](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2004)
* export input schemas for various nodes and add comprehensive tests ([86f8b8e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/86f8b8ec108c81e27de774aa3712c8851479047b))
* implement subscribeRegistryUpdates function for streamlined registry updates and add unit tests for entity registry ([fe371c3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fe371c3a702c6cf5de2adacd842058d7d0bd755e)), closes [#2086](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2086) [#2042](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2042)
* **storage:** use Node-RED context for persistent state ([24f28c0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/24f28c0c37954fde1d4688e57be5c0e9ccf73332))
* value versions and Available for number, text, select and time ([#2131](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2131)) ([5a9cceb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5a9cceb9b86c44446ddd5aea8d1302a3cddb5dcb))


### Bug Fixes

* **action:** keep the selected action when the server changes ([#2121](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2121)) ([af0891a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/af0891ad59db6ee140400cfd207701f22ce117ac))
* **deps:** update dependency jsonata to v2.2.1 [security] ([#2092](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2092)) ([5a2a577](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5a2a577baf4b92666adf8b98a99601a14a30c11c))
* **deps:** update dependency jsonata to v2.2.2 ([#2111](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2111)) ([ca1f69c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ca1f69c9c4a121fa0ec986eef5930817a5d56acf))
* **deps:** update dependency ws to ^8.23.0 ([#2113](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2113)) ([4355dd7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4355dd7da217f1ff9cf50098c58df6b293340aab))
* **get-history:** enhance GetHistoryController to support message date overrides and add unit tests ([e8efe30](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e8efe30e644b893d44c432cff75a8636d5a0a373)), closes [#2016](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2016)
* **renovate:** add minimum release age rule for npm packages ([568d32b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/568d32bca0acb8331094f6903397e5c87b3cfbb4))
* report entity updates Home Assistant rejects ([#2112](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2112)) ([ff4dd46](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ff4dd465019d5140856c69821d1983ed3c976567))
* **sensor-base:** implement inputOverride handling in SensorBaseController and add unit tests ([3d09e39](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3d09e397bd9b9d02bff8e241bf21ca045bd59815)), closes [#900](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/900)
* **server:** update migration functions to preserve configured values during schema migration ([f43e1eb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f43e1eb4bb4342d2a4282a1e18a8d860c494acfd)), closes [#2024](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2024)
* **ValueEntityIntegration:** handle errors in updateValue and add unit tests ([f5a4bf6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f5a4bf670772a075742dacc0bfadd354e74e8292)), closes [#1287](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1287)
* **wait-until:** prevent early return in onInput when inactive and add test for overlapping events ([6f6d884](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6f6d88480384ad2548a3085e3fcd3e1e4de4b1b6)), closes [#1797](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1797)
* **wait-until:** update entity handling in WaitUntilController and add unit tests ([d6cf41d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d6cf41d8822005f373573efa087aea81daca8333)), closes [#1781](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1781)
* **websocket:** don't crash on invalid JSON during auth ([#2122](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2122)) ([3f92b80](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3f92b80538127fc3e9ef0fca4c7a5ebf5e0b6e53))


### Code Refactoring

* **tests:** update assertions to use 'toHaveBeenCalledExactlyOnceWith' for consistency ([ca2336f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ca2336fb5d08d4407a2d4723558043b4c7431a48))
* update TypeScript eslint rules and improve tests ([83480f4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/83480f4db6df2ed74af8b166899c13c0e938f4e2))
* use the entity state names from home-assistant-js-websocket ([#2141](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2141)) ([a42d46c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a42d46c0fe8f8182b6da078be7bbbf415549bcd5))


### Tests

* **GetHistory:** update outputLocationType to use ContextLocation and add ClientState import ([be9ee90](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/be9ee9077549763faacfa35bdbfb85d0141980f8))


### Miscellaneous Chores

* add dependencyDashboard setting to renovate configuration ([a28ec67](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a28ec67c9588af00da2f9e8cec0a8bf418de1f7c))
* add exclude option for test directory in tsconfig ([b962b58](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b962b584855fb4055204d9403b45c84a26a75870))
* **deps:** replace dependency eslint-plugin-vitest with @vitest/eslint-plugin ^1.0.1 ([#2099](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2099)) ([0f87675](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0f87675ca7bcd3b07f3f83192f1fdee8fc4d94e7))
* **deps:** update axios, geolib, home-assistant-js-websocket, joi, and ws to latest versions ([8076cff](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8076cff79a174d0175dbe6bf83bcbd30e32e9dd6))
* **deps:** update dependency @types/jqueryui to ^1.12.25 ([#2100](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2100)) ([b1b26aa](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b1b26aa82c72c2bdf18c111efc4a014048488243))
* **deps:** update dependency @types/lodash to ^4.17.27 ([#2102](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2102)) ([a9eb7a6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a9eb7a695056096e242f7ab93bfa8de70b7ac1a8))
* **deps:** update dependency @types/lodash to ^4.17.28 ([#2138](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2138)) ([d36aa00](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d36aa008fe0d1b324f2af7d2770a91d2ad9178c6))
* **deps:** update dependency @types/node to ^22.20.7 ([#2132](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2132)) ([950a73b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/950a73bb1cb1f36f9d6bcfd289f6f84f51a427c9))
* **deps:** update dependency @vitest/eslint-plugin to ^1.6.28 ([#2103](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2103)) ([d3e08ea](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d3e08eaa267ecb9eefa7577a2524699693c6c552))
* **deps:** update dependency @vuepress/bundler-vite to ^2.0.0-rc.32 ([#2115](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2115)) ([b447e3d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b447e3d019786f6b6c83e9885721a1089fbe6c6d))
* **deps:** update dependency @vuepress/bundler-vite to ^2.0.0-rc.33 ([#2133](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2133)) ([c2cef12](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c2cef129d14217f9f39284e6ee19d15499285a20))
* **deps:** update dependency @vuepress/plugin-copy-code to ^2.0.0-rc.138 ([#2116](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2116)) ([b81ced3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b81ced3aadfdeff763a3ae4e15191a79207273d1))
* **deps:** update dependency @vuepress/plugin-copy-code to ^2.0.0-rc.139 ([#2123](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2123)) ([2819e6c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2819e6c0006227beb7b3be5b239632fedbaa19af))
* **deps:** update dependency @vuepress/plugin-copy-code to ^2.0.0-rc.142 ([#2134](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2134)) ([e186ea9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e186ea97fedf630d287d757e75fd3d4321587da5))
* **deps:** update dependency @vuepress/plugin-markdown-include to v2.0.0-rc.137 ([#2104](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2104)) ([2796f6d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2796f6ddd5b7d9e0110c4e1935eb6aa5db7c3d82))
* **deps:** update dependency @vuepress/plugin-markdown-include to v2.0.0-rc.138 ([#2117](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2117)) ([867fd71](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/867fd7125a8c35fc982d76928a20921ac95e648f))
* **deps:** update dependency @vuepress/plugin-markdown-include to v2.0.0-rc.139 ([#2124](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2124)) ([560cd9f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/560cd9f4cec0443378d00fda1c7b09e10350cb2b))
* **deps:** update dependency @vuepress/plugin-markdown-include to v2.0.0-rc.142 ([#2135](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2135)) ([b54df8b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b54df8b7c0e97e942b506ed42fd5c608764c8870))
* **deps:** update dependency @vuepress/plugin-prismjs to ^2.0.0-rc.138 ([#2118](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2118)) ([561790c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/561790c0a9f4782fea03fc0d26b1d143e2676702))
* **deps:** update dependency @vuepress/plugin-prismjs to ^2.0.0-rc.139 ([#2125](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2125)) ([477d553](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/477d553c552b8d9e0e31dc039716d992c0bbc629))
* **deps:** update dependency @vuepress/plugin-prismjs to ^2.0.0-rc.142 ([#2136](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2136)) ([c98ea4c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c98ea4c5d182bbb589f90777b75c4667cdbeda45))
* **deps:** update dependency autoprefixer to ^10.6.2 ([#2105](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2105)) ([760024b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/760024bb29589e97fe3ac4b7a17025a31e7960c7))
* **deps:** update dependency autoprefixer to ^10.7.0 ([#2130](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2130)) ([cb4c28c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cb4c28cdae5d4e27233ce71dad98c209aa2f0c5d))
* **deps:** update dependency eslint-config-prettier to ^10.1.9 ([#2139](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2139)) ([2d1a3d2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2d1a3d26788ec17a8f7ad2e8f8ca13470ff0dd48))
* **deps:** update dependency lint-staged to ^17.6.1 ([#2119](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2119)) ([cab0347](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cab03476e11da55610167ff93523a0025bc99c39))
* **deps:** update dependency lint-staged to ^17.6.2 ([#2126](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2126)) ([4691a68](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4691a68f0c58eadb4d56bd1ffa452db88053776a))
* **deps:** update dependency node to v24.22.3 ([#2114](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2114)) ([9903fea](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9903fea1976fd097f1c8e7beadddf3f8200eb65e))
* **deps:** update dependency node-red to ^5.0.10 ([#2127](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2127)) ([46c3857](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/46c385780812dbf616e59cc2d966179575157b1f))
* **deps:** update dependency node-red to ^5.0.9 ([#2106](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2106)) ([75cf424](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/75cf42461e2b4bba19e39cb09b4375ed9beed82d))
* **deps:** update dependency postcss to ^8.5.32 ([#2107](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2107)) ([b5ba8f4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b5ba8f44c65cedc9da0324bc62d8704deb0ad420))
* **deps:** update dependency postcss to ^8.5.33 ([#2120](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2120)) ([d678f8b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d678f8bb73447ec18808dac6c90c356496033897))
* **deps:** update dependency prettier to ^3.9.10 ([#2108](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2108)) ([424196c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/424196c1a75f211b6ff5905aba7d2b7e04b52103))
* **deps:** update dependency vue to ^3.5.45 ([#2109](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2109)) ([9d7d264](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9d7d264e3e7c9efdf10aa32badf848911484439a))
* **deps:** update dependency vue to ^3.5.46 ([#2128](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2128)) ([b15a18a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b15a18afa308a71e671617415f75bded2c5706bf))
* **deps:** update vuepress monorepo ([#2129](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2129)) ([854e1b0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/854e1b032e0ce3f6165194e1cf73bbe206c4e308))
* **deps:** update vuepress monorepo ([#2137](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2137)) ([a76fbd8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a76fbd86fe66b87d8d1e2e99616a6e8d1562f981))

## [0.83.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.82.0...v0.83.0) (2026-11-05)


### ⚠ BREAKING CHANGES

* State Type no longer changes the state in `msg.data`, `entity` or `prevEntity`. Use the entity state output property to cast.

### Features

* add $outputData() function to access node output data in JSONata expressions ([97fbc31](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/97fbc31ff5f4ea45c7991aceb852e7d645e6eee5))


### Performance Improvements

* clone websocket data only when it is sent to the user ([94b9a43](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/94b9a43be2d942046a831198b6f2893cd898f6f5))
* **output-properties:** clone any object output instead of a type list ([94b9a43](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/94b9a43be2d942046a831198b6f2893cd898f6f5))


### Documentation

* **state-nodes:** remove original_state references ([94b9a43](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/94b9a43be2d942046a831198b6f2893cd898f6f5))


### Code Refactoring

* Enhance output controllers with typed input service integration ([f6fdffd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f6fdffdc22903b296cb035902d556105286a786a))


### Build System

* **deps-dev:** bump chokidar from 5.0.0 to 6.0.0 ([#2088](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2088)) ([2d31b90](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2d31b909459faa6ca8d66007805edec66df06155))
* **deps-dev:** bump eslint-plugin-prettier from 5.5.6 to 5.5.7 ([#2081](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2081)) ([469ad8f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/469ad8f51cb3dd5350e4f751eb0470f93d538aef))
* **deps-dev:** bump markdown-it from 14.3.2 to 14.3.3 ([#2084](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2084)) ([b4113cb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b4113cb2eaabc451f84e8a4b0059b579053976d4))
* **deps-dev:** bump pnpm from 12.8.2 to 12.17.0 ([18ad49d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/18ad49d22f0e502ffbe6a538757425606aefed09))
* **deps-dev:** bump postcss from 8.5.29 to 8.5.30 ([#2082](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2082)) ([0a614ad](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0a614ad18432d23eae8511a3c3ae79b0ca82617c))


### Miscellaneous Chores

* **deps:** update dependency joi to v18.3.1 [security] ([#2097](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2097)) ([fe204f8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fe204f82bfd77323518587dee0242eba6447e8fb))
* **events-state:** remove event data from default output properties ([94b9a43](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/94b9a43be2d942046a831198b6f2893cd898f6f5))
* remove Dependabot configuration and add Renovate configuration ([8ee85b6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8ee85b63938e816ce2fafabc706d01c52353a333))

## [0.82.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.81.0...v0.82.0) (2026-10-11)


### Features

* **action:** expose service call context to output properties ([2910cf7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2910cf740c9c19dead9c05f8a5e6b13be50981cc))
* **binary sensor:** add "glass_break" binary sensor device class ([#2077](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2077)) ([390e864](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/390e864a869299ee8eb3f616fd59bd3cb8a00fb8))


### Bug Fixes

* **config-server:** strip trailing slashes from the base URL ([#2045](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2045)) ([f18dc3f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f18dc3f9ce3043c8ee72c2fb54fa830d17078340))


### Styles

* **autosort:** reorder import statements in virtual-select.ts for clarity ([b8f9b65](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b8f9b65d5172c7a869a4190596c4db86e80c16e6))


### Build System

* **deps-dev:** bump @types/debug from 4.1.12 to 4.1.13 ([#2072](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2072)) ([6bdc33e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6bdc33e1299a1ba99316ccb2b5e6341b614f4b27))
* **deps-dev:** bump @vitest/coverage-v8 from 4.0.16 to 5.0.3 ([#2065](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2065)) ([caf1c8a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/caf1c8afa49577fd30bc3adc019b7e11f9fd29a4))
* **deps-dev:** bump @vuepress/plugin-copy-code ([#2071](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2071)) ([a3bf364](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a3bf3647413eba520409252ec992c2c00f65d214))
* **deps-dev:** bump @vuepress/plugin-prismjs ([#2067](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2067)) ([20ac24d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/20ac24d9fdfd6de29986ad836f166276a4334470))
* **deps-dev:** bump @vuepress/plugin-register-components ([#2073](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2073)) ([4889a04](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4889a04e32ad2b300cdbb8d09cd62a12d4121108))
* **deps-dev:** bump esbuild from 0.27.2 to 0.28.2 ([#2066](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2066)) ([e0484e8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e0484e88f6ba3ff5318903a6cddd6c0ea04bdc8f))
* **deps-dev:** bump eslint-plugin-prettier from 5.5.5 to 5.5.6 ([#2069](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2069)) ([651ead8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/651ead89b7ce2397ce46b8127956dfbcbd5dca3a))
* **deps-dev:** bump eslint-plugin-simple-import-sort ([#2070](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2070)) ([09daa58](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/09daa58bf1924934817e0ce57a012bb85d22d750))
* **deps-dev:** bump lint-staged from 16.2.7 to 17.6.0 ([#2074](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2074)) ([ab820e9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ab820e9759536eb0ab89213600c99ebc286f1beb))
* **deps-dev:** bump markdown-it from 14.1.0 to 14.3.2 ([#2064](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2064)) ([0c40e55](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0c40e553cf6097a16439335e0cc438ce5240a8c5))
* **deps-dev:** bump sass from 1.97.3 to 1.105.1 ([#2068](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2068)) ([91d7b05](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/91d7b058770b0257c81750bf92fe6cb4d9332b8d))


### Miscellaneous Chores

* Update dependencies ([5256a60](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5256a6028c00f5be9dcd47575e5b7e93bd645e2a))

## [0.81.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.80.3...v0.81.0) (2026-10-02)


### ⚠ BREAKING CHANGES

* Node.js 18 is no longer supported

### Features

* Add K (Kelvin) and temperature_delta to sensor & number entities ([2947e33](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2947e33f3bf4e30efc784874d16f1715408f676d))
* **ha:** announce package version on nodered/version ([#2039](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2039)) ([e58a788](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e58a78852077efab05606e2010107b6172baebf7))
* move Calendar node out of beta and mark as released ([47c2dbf](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/47c2dbfad6390423b002fdb4c3029e82d0691e28))
* move Sentence node out of beta ([5c1011a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5c1011afe18536310219f72d7d4f7386f82c787a))
* **sensor:** Available typed-input for sensor and binary_sensor ([#2041](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2041)) ([a429250](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a4292506dd043d28dc5c459fd815cf17cff5ee02))


### Bug Fixes

* Handle undefined JSONata timeout values gracefully ([#1925](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1925)) ([146909a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/146909a7019cff3fbfb4a4bb53d33e79a2a19d1b))
* **issues:** ensure issue listeners are properly cleaned up before updates ([a3f7373](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a3f7373a5c67e9d036e08b06d70ed5b31edddb79)), closes [#2059](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2059)
* Keep HA websocket open until entity unregister finishes ([c0ba983](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c0ba98322d5f34a4f0a3038ea22f6485ceabecd6))
* **websocket:** handle invalid websocket frame status code 1006 ([2c2d2b3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2c2d2b35433838e57759fe8c1b21b72361d3e38d)), closes [#1824](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1824)
* **websocket:** time out a stalled connect/auth handshake so retry can fire ([5783375](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5783375a462501416c84d2f400cca4be00ef7fa1))


### Documentation

* change example input for action node ([c474d1c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c474d1c7a8de1bc9033d050acd0e17ab2c5c13ac))
* **poll-state:** document "Output on change" option for poll-state node ([#1948](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1948)) ([c0e2609](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c0e260915adde7186e0911574ec001d91e0c04db))
* update copilot instructions for improved clarity and detail ([3c69319](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3c693194670e12962e9aef9fdeac32aa08d47a58))
* Update State Boolean documentation to reflect actual case-sensitive behavior ([#1949](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1949)) ([7c27078](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7c27078ab7d5f5ddddd181d94f4ce6a666623555))


### Styles

* prettier changes ([800fdec](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/800fdec907be4a8fd336cb6a153a30da7e2ba339))


### Build System

* add pnpm workspace configuration with build allowances and overrides ([463e5ef](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/463e5ef4a61e9912fd5ecc8a58c00e83aaa3e692))
* **deps-dev:** bump @types/lodash from 4.17.20 to 4.17.21 ([#1937](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1937)) ([5321d7b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5321d7b77ffd5477d0c4040102497623f3de7c3e))
* **deps-dev:** bump @types/lodash from 4.17.21 to 4.17.23 ([#1971](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1971)) ([adccd66](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/adccd6615154ac124cfa9c2a356c83387ab8ab05))
* **deps-dev:** bump @types/node from 22.19.0 to 22.19.1 ([#1928](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1928)) ([667cb84](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/667cb8416e3f172e212e68088906a520d6797a08))
* **deps-dev:** bump @types/node from 22.19.1 to 22.19.3 ([#1962](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1962)) ([1e08da5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1e08da56b70ab6127987f0cf1c7a268b9ecfc788))
* **deps-dev:** bump @types/node from 22.19.3 to 22.19.5 ([#1974](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1974)) ([e378fe5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e378fe5dea84c30267817cfcf0d368ddc212b303))
* **deps-dev:** bump @types/node from 22.19.5 to 22.19.7 ([#1977](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1977)) ([6ade3d6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6ade3d6de28b5b5d61eae5fb6973612dbce964b4))
* **deps-dev:** bump @vuepress/plugin-copy-code ([#1946](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1946)) ([2857067](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/285706743513cbb001cc4d483804679581850adb))
* **deps-dev:** bump @vuepress/plugin-copy-code ([#1957](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1957)) ([dc642a5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dc642a591d91b14a681334a48460fc637f25e89e))
* **deps-dev:** bump @vuepress/plugin-copy-code ([#1993](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1993)) ([cddfb20](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cddfb20d59bc0176c6e90d8420be40ced2dbf5a5))
* **deps-dev:** bump @vuepress/plugin-markdown-include ([#1947](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1947)) ([0e4d5df](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0e4d5dfa25079d46d67c86fe0094ee633067475a))
* **deps-dev:** bump @vuepress/plugin-markdown-include ([#1958](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1958)) ([2e8a60e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2e8a60e6311bda754752195c3da5fde3cabf6a69))
* **deps-dev:** bump @vuepress/plugin-markdown-include ([#1995](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1995)) ([4ee239e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4ee239e06979199d8e41c4c2cef62c99e7ed7ba8))
* **deps-dev:** bump @vuepress/plugin-prismjs ([#1945](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1945)) ([42860eb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/42860eba725e9f3d55ff11b1e18677b6372fdb1a))
* **deps-dev:** bump @vuepress/plugin-prismjs ([#1961](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1961)) ([348460a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/348460a37470712b007d195f1f99f90f110db9f1))
* **deps-dev:** bump @vuepress/theme-default ([#1963](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1963)) ([085004a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/085004a37526dbe0f26275568605db8436896da3))
* **deps-dev:** bump autoprefixer from 10.4.21 to 10.4.22 ([#1926](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1926)) ([ee9c7d4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ee9c7d4afeb88a7ff63e8921befad26abbbb4f6c))
* **deps-dev:** bump autoprefixer from 10.4.22 to 10.4.23 ([#1959](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1959)) ([c20f9ed](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c20f9ed3d5d043c868e06ebc0e2b372b29ea9055))
* **deps-dev:** bump autoprefixer from 10.4.23 to 10.4.24 ([#1992](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1992)) ([e65a137](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e65a137bec4b55e615675281a44f2d4122c265e4))
* **deps-dev:** bump cheerio from 1.1.2 to 1.2.0 ([#1987](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1987)) ([247249f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/247249f43aea109cf74d3c94702da7a9efbcc020))
* **deps-dev:** bump cssnano from 7.1.2 to 8.0.2 ([#2052](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2052)) ([7ab2449](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7ab2449ac9aba1b54d5240dd526a629de3c17c4f))
* **deps-dev:** bump esbuild from 0.27.0 to 0.27.1 ([#1953](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1953)) ([67e8376](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/67e8376e021f8b62b4552e482bf8ec42e174f5d3))
* **deps-dev:** bump esbuild from 0.27.1 to 0.27.2 ([#1964](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1964)) ([204992f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/204992ffd0fa864323cd3237e2d08bd93317ed34))
* **deps-dev:** bump eslint-plugin-prettier from 5.5.4 to 5.5.5 ([#1980](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1980)) ([558dcf8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/558dcf8cd69bd643af8908b8948d5653dbe35a26))
* **deps-dev:** bump lint-staged from 16.2.6 to 16.2.7 ([#1935](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1935)) ([90431af](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/90431af53deb69fe1d62813c243bb175c3b67f45))
* **deps-dev:** bump nock from 14.0.10 to 14.0.17 ([#2054](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2054)) ([978cdbc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/978cdbcd3c7c231c7417e624e7fe066df8de2eb2))
* **deps-dev:** bump node-red from 4.1.1 to 4.1.2 ([#1951](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1951)) ([db5ea09](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/db5ea0904c558e085164879fd9b037bd37e444c7))
* **deps-dev:** bump node-red from 4.1.2 to 4.1.3 ([#1972](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1972)) ([8ebaf46](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8ebaf464e8d829c10bd08879ff3d29afe38ea25c))
* **deps-dev:** bump node-red-node-test-helper from 0.3.5 to 0.3.6 ([#1979](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1979)) ([c83838c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c83838c272a97bf26e94c9774a64ea5b422b80d1))
* **deps-dev:** bump postcss from 8.5.6 to 8.5.23 ([#2044](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2044)) ([6a91547](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6a9154770a98d91263950070ba5340b108610261))
* **deps-dev:** bump prettier from 3.6.2 to 3.7.4 ([#1952](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1952)) ([43f7a1a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/43f7a1a7a3317b7ea325305bea6c8754e86ffebe))
* **deps-dev:** bump prettier from 3.7.4 to 3.8.0 ([#1978](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1978)) ([485cb75](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/485cb75c325404821512a2747e434889f10a5bab))
* **deps-dev:** bump prettier from 3.8.0 to 3.8.1 ([#1989](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1989)) ([9bad6f5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9bad6f5774026399bdc9eaa0b0b6026fc9c88674))
* **deps-dev:** bump sass from 1.93.3 to 1.94.0 ([#1927](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1927)) ([afb069a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/afb069a8f6fa0659ab17b728031bbe6329acad48))
* **deps-dev:** bump sass from 1.94.0 to 1.94.2 ([#1939](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1939)) ([be382ab](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/be382abbdbe566cd875136356060a11b904a0b94))
* **deps-dev:** bump sass from 1.94.2 to 1.96.0 ([#1960](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1960)) ([62a36af](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/62a36af2957305686bf5a41968a68e5114515fc4))
* **deps-dev:** bump sass from 1.97.0 to 1.97.1 ([#1965](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1965)) ([fc5a757](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fc5a75728dc27b1cdc088f196a30a61667eb914c))
* **deps-dev:** bump sass from 1.97.1 to 1.97.2 ([#1975](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1975)) ([73a9e68](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/73a9e68bb3f00282b905b645f5ec3e67da1f3e2d))
* **deps-dev:** bump sass from 1.97.2 to 1.97.3 ([#1988](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1988)) ([0fb3024](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0fb3024d570e6faa7277455d1a3c58f0d2b1f2b4))
* **deps-dev:** bump vitest from 4.0.16 to 4.1.11 ([#2050](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2050)) ([9f80477](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9f804770e2958e64f93feb64642b6f23530b0c9a))
* **deps-dev:** bump vitest from 4.1.11 to 5.0.2 ([#2055](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2055)) ([49c9583](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/49c958308d3f8ead1ae3b1e790d4973b97dbc32b))
* **deps-dev:** bump vitest-mock-extended from 3.1.0 to 5.1.1 ([#2051](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2051)) ([07e49f4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/07e49f4eb1c3ce9af48625db38205ac425145e67))
* **deps-dev:** bump vue from 3.5.24 to 3.5.25 ([#1938](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1938)) ([ad2b02a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ad2b02a0dd8d1abc35437fb132da7568e9b4e71b))
* **deps-dev:** bump vue from 3.5.26 to 3.5.27 ([#1986](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1986)) ([66b82b1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/66b82b11f06dac86007d8579b855f3c3f06d3edf))
* **deps-dev:** bump vue from 3.5.27 to 3.5.42 ([#2053](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2053)) ([36284f9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/36284f91974267ab7ee6abd72e971869483846d5))
* **deps:** bump actions/checkout from 5 to 6 ([#1940](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1940)) ([84f98f0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/84f98f0ad04bc0242ba4847dde8e5065132f40f8))
* **deps:** bump actions/checkout from 6 to 7 ([#2037](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2037)) ([868d9e7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/868d9e7d70018404d94256295371ee1406e0980a))
* **deps:** bump actions/github-script from 8 to 9 ([#2013](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2013)) ([7a4914c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7a4914cad7774d9e286b51e3e2d0392dc112642f))
* **deps:** bump actions/setup-node from 6 to 7 ([#2038](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2038)) ([b882c13](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b882c13fdad324919ffd46537fba95286f3f91d2))
* **deps:** bump actions/stale from 10 to 11 ([#2043](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2043)) ([f6fec7b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f6fec7bc3c292cf5f04c875c198e9564c8f6400f))
* **deps:** bump axios from 1.13.2 to 1.13.4 ([#1991](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1991)) ([952665c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/952665cdd1b5385bc11d9477be55ea29718a5f21))
* **deps:** bump axios from 1.13.4 to 1.20.0 ([#2056](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2056)) ([f4ef024](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f4ef02462364f09fabefbab4189629e5f1a07c60))
* **deps:** bump dependabot/fetch-metadata from 2 to 3 ([#2014](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2014)) ([644e880](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/644e880ca1349c9fd7d06c54e8246a3aa8ab18e4))
* **deps:** bump googleapis/release-please-action from 4 to 5 ([#2017](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2017)) ([d667502](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d667502d2ad6b18f1a32bf40bf31fecb4549f953))
* **deps:** bump home-assistant-js-websocket from 9.5.0 to 9.6.0 ([#1936](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1936)) ([03bec8a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/03bec8a92e82b9dba91be21dbaf3c11453a7eac8))
* **deps:** bump lodash from 4.17.21 to 4.17.23 ([#1984](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1984)) ([a948dcf](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a948dcf336063ea75a683a7e59a9854b5e92cac7))
* **deps:** bump pnpm/action-setup from 4 to 6 ([#2012](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2012)) ([35da852](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/35da85241b8c5f5e32c375e07bf02f84fe0f1b65))
* **deps:** bump ws from 8.18.3 to 8.19.0 ([#1973](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1973)) ([0265e2e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0265e2ebcd9cf716e0a72e7033df92297eb8d830))
* drop Node.js 18 from supported versions ([b505cea](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b505cea31916ab8077e8de46e797f91e64802b04))
* migrate build scripts from build.js to build.mjs ([b75522a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b75522a470560dae0baea0ac20634d98969f199b))
* remove sticky version for dependency "del" from Dependabot configuration ([1085567](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/108556785bcb55de1a37b41a6af5839d2a750d3b))
* update dev-dependencies ([10efe63](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/10efe63b7d5be270255ce52c221fc6e67f41fa2c))


### Continuous Integration

* checkout fork head for format-docs workflow ([#2032](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2032)) ([31c2585](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/31c2585ccc71b03cb622dc88693bcd7ba3dc8b70))


### Miscellaneous Chores

* align source formatting with prettier ([#2026](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2026)) ([225ae42](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/225ae42cac1ab231c69807e98b730333f51a1751))
* **deps:** update dependencies to latest versions ([463e5ef](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/463e5ef4a61e9912fd5ecc8a58c00e83aaa3e692))
* prettier-fix files already failing check on main ([#2033](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2033)) ([bf57766](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bf577664b06baa4d8537b42cf69165719f25cd96))
* remove unused build.js ([10efe63](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/10efe63b7d5be270255ce52c221fc6e67f41fa2c))
* repair pnpm lockfile and pin prettier 3.9.6 ([#2040](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2040)) ([6d75fbd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6d75fbdc5e849b839b473a9e63aa9e721e866f2f)), closes [#2036](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2036)
* **workflows:** update Node.js versions and dependencies in CI configurations ([fdf9dd3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fdf9dd3e22feaa99acb74cdb4f0a30f53cf291a8))

## [0.80.3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.80.2...v0.80.3) (2025-11-16)


### Bug Fixes

* **config-server:** improve ha_boolean migration to handle string input correctly ([d7c477c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d7c477c11bd6950151ed8e4b7381eda1cbf9c3d7))
* **current-state:** update checkForDuration logic to include 'habool' type condition ([44d5fe1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/44d5fe1bb8414204fdddcd1f14cec75c04966476)), closes [#1923](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1923)

## [0.80.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.80.1...v0.80.2) (2025-11-13)


### Bug Fixes

* **comparator:** enhance number comparison logic and add related tests ([3bede3e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3bede3ec07d5fb0f4039434a5d5d30bd47228cf6)), closes [#1918](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1918)


### Code Refactoring

* **ifstate:** streamline availableTypes function and improve type handling ([bc8ab74](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bc8ab74ea1007fbe3b3c485dfd3e5464c88ec924))

## [0.80.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.80.0...v0.80.1) (2025-11-12)


### Bug Fixes

* **current-state:** Restore missing message context in conditional state handling ([b66dce2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b66dce28d603a8031ad028bbf5423a618e8d5d9b)), closes [#1916](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1916)


### Build System

* **link.sh:** improve error messages and enhance library linking process ([41f8e89](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/41f8e8950decc4e13d2f5edba9271ddce24808a2))

## [0.80.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.79.4...v0.80.0) (2025-11-11)


### Features

* add Home Assistant Boolean type to state condition checks ([8b554ee](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8b554ee354db60a2e25074657c6d718fa4fdc76f))
* **config-server:** migrate Home Assistant state booleans to array format ([8b554ee](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8b554ee354db60a2e25074657c6d718fa4fdc76f))


### Documentation

* add Issues Guide to explain state type deprecation and handling ([2cab1d7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2cab1d7072db31f15153921ff81fccf3f762814e))
* add markdown include plugin and update documentation snippets for Home Assistant nodes ([d130cab](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d130cab8a86ce67631d99566d989d7752f24847d))
* fix formatting of entity header in output properties guide ([13cdeb8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/13cdeb8980dc901303f68160d5640b52b124e0c0))
* update and clarify documentation for Home Assistant Boolean states ([8b554ee](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8b554ee354db60a2e25074657c6d718fa4fdc76f))


### Build System

* **deps-dev:** bump esbuild from 0.25.12 to 0.27.0 ([#1914](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1914)) ([a857a3b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a857a3b44738553b2a9e7688c0763171c567e416))
* **deps:** bump axios from 1.13.1 to 1.13.2 ([#1913](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1913)) ([3ae698e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3ae698ef235d556a5bc4f60c59bdd386eadf3a64))
* remove prepublishOnly script to streamline build process ([857d25c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/857d25ca1136bdf677fb108abb9a20f03362f71d))
* update Node.js version to 22 in documentation workflow ([85e4171](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/85e41719bd4d15bbdfcbeeca0aeef5cc4139f46e))
* Update pnpm ([7cfc063](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7cfc063f27a8e7506ddb092d873db0e6245914e4))


### Miscellaneous Chores

* enhance link script with environment detection and error handling ([170c8f8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/170c8f84fb777ed2d96b0d94ca6d601642c6670e))
* Update vuepress ([9d4c1a9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9d4c1a923a1b7d0d59bc570c8f80f6d73a8a47ee))

## [0.79.4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.79.3...v0.79.4) (2025-11-03)


### Bug Fixes

* **deprecated-settings:** update state type handling to use new property name ([ef6cf5a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ef6cf5a0c16514c367cb806c1a4a0caf2acc0f56))

## [0.79.3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.79.2...v0.79.3) (2025-11-03)


### Bug Fixes

* **events-state:** correct deprecated config property name from stateType to state_type ([f7c9c0f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f7c9c0f23b550c535810d86c09042b6172a2d7b2))
* **package:** update prepublishOnly and prepack scripts to use pnpm ([591adbd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/591adbd212af12fe8b2ba34460e424019de16886))


### Build System

* **deps-dev:** bump @types/express from 4.17.24 to 4.17.25 ([#1904](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1904)) ([f946c71](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f946c7190c1bd1cf92ab25c233297b535597575d))
* **deps-dev:** bump cssnano from 7.1.1 to 7.1.2 ([#1905](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1905)) ([003af17](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/003af171370df19bf661aad88563c264e1446a36))
* **deps-dev:** bump esbuild from 0.25.11 to 0.25.12 ([#1906](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1906)) ([c537722](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c537722ba220ca50ee16803aaebc4bbea52cc69e))
* **deps-dev:** bump sass from 1.93.2 to 1.93.3 ([#1902](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1902)) ([8cb0806](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8cb080676edb98b80145c5b116251c71ecfc4b98))
* **deps:** bump axios from 1.13.0 to 1.13.1 ([#1903](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1903)) ([d609a19](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d609a19b9a55b680e2a586469ade1dd459d7bcae))

## [0.79.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.79.1...v0.79.2) (2025-11-02)


### Bug Fixes

* **events-state:** Re-add "for" elements accidentally removed ([09a850f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/09a850f9124a2b2372a033aa534fc8e80b73c84f)), closes [#1899](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1899)

## [0.79.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.79.0...v0.79.1) (2025-11-01)


### Bug Fixes

* Make sure the default of the entity state is a string for output properties ([86cada4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/86cada4e8510de13a24b955ec657f30879d86230))


### Continuous Integration

* add pull-requests permission to CI workflow ([14e783c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/14e783c3389523176f59c31cb8601eb47e27e2ec))
* adjust permissions in CI and publish workflows ([f737333](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f7373338b8826777bcc676165bcd787ae2da1cad))
* remove permissions from CI workflow and ensure OIDC is set in publish workflow ([466c748](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/466c7480f9b95bafd4296593612964700dd6bfa2))
* update permissions for OIDC in CI workflow and remove from publish workflow ([583bf05](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/583bf0504c8a3fbd7db68fd1aacf25d02c53db4a))

## [0.79.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.78.2...v0.79.0) (2025-10-27)


### ⚠ BREAKING CHANGES

* Deprecated the `state type` configuration, which will be fully removed in version 1.0.

### Features

* introduce entity state casting and deprecate state type configuration ([16f1177](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/16f1177bc76471c4d436b6c917d6a6c8fdb1f59f))


### Documentation

* **cookbook:** update actionable notifications subflow for Android to v2.0.0 and add new subflow JSON ([50deb52](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/50deb5287ed8feda8b543d2ebeceb56113979148))


### Code Refactoring

* **calendar:** update optional fields to use undefined instead of null/undefined ([18bbcd2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/18bbcd217178e578e9c43d952b00b520e32144a9))
* **mustache:** switch to named import for mustache and clean up code ([51ce45c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/51ce45c61396bac436fb0f83b45c2f93fe9928ab))


### Tests

* **calendar:** add uniqueId generation tests for various scenarios ([18bbcd2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/18bbcd217178e578e9c43d952b00b520e32144a9))


### Build System

* add pnpm overrides for jsonata to unify versions and resolve type conflicts ([a3c726c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a3c726cb580ea5247f1465837ddbca2f581315e2))
* add TypeScript type checking to build process and improve file handling ([234f26f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/234f26f05e9cd96ebd276f3ca62992609d89f877))
* **deps-dev:** bump @types/mustache from 4.2.5 to 4.2.6 ([#1879](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1879)) ([807987a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/807987a0557f923ecebb4e3aee16496a5e8c9c6a))
* **deps-dev:** bump @types/node-red-node-test-helper ([#1893](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1893)) ([234d463](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/234d463a73715fb324a210bd57ecb8a14afa7ddd))
* **deps-dev:** bump cheerio from 1.0.0 to 1.1.2 ([#1877](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1877)) ([dba374a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dba374a638620f749928908a9b83f876b038cede))
* **deps-dev:** bump cssnano from 7.0.6 to 7.1.1 ([#1874](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1874)) ([ae46388](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ae46388d86e08725f76420ed8645694fd1e88d30))
* **deps-dev:** bump esbuild from 0.25.10 to 0.25.11 ([#1887](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1887)) ([e5cb465](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e5cb465fa5ca6ef714e25c244c331b2c5fc3c7c0))
* **deps-dev:** bump eslint-config-prettier from 10.1.2 to 10.1.8 ([#1882](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1882)) ([3e77864](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3e77864dc4889f38ce0e5191faa3827f6efcf920))
* **deps-dev:** bump eslint-plugin-prettier from 5.2.3 to 5.5.4 ([#1876](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1876)) ([9b28555](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9b285555e97d8cebc05bed08dd9c232b537d6c60))
* **deps-dev:** bump lint-staged from 15.4.3 to 16.2.3 ([#1873](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1873)) ([acfaec2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/acfaec22c8eb3fe1a68313af58d02a51ffa58b9e))
* **deps-dev:** bump lint-staged from 16.2.3 to 16.2.4 ([#1883](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1883)) ([90164c5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/90164c563892f7f8b836d7679ea98ac5cd6b0cdc))
* **deps-dev:** bump lint-staged from 16.2.4 to 16.2.6 ([#1891](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1891)) ([e7c7a4c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e7c7a4c63927e79b517acc544abaceb1703be145))
* **deps-dev:** bump node-red from 4.1.0 to 4.1.1 ([#1884](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1884)) ([319f7bc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/319f7bce6944c5c53828b1290cfd2cee6e80b179))
* **deps-dev:** remove unused @types/bonjour dependency ([e657fae](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e657fae05dd46f3407fa31f5aebd238204264290))
* **deps-dev:** remove unused @types/string.prototype.matchall dependency ([478a2b6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/478a2b654fe5d80ce601f27966775feeed19177e))
* **deps:** add @types/express to dependency update configuration ([8426d00](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8426d006305ecb01040e29716831bdb37833fb7c))
* **deps:** bump actions/setup-node from 5 to 6 ([#1888](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1888)) ([c72a260](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c72a2605c10a974cb188873aedf324d89761accb))
* **deps:** bump axios from 1.12.2 to 1.13.0 ([#1895](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1895)) ([276e53d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/276e53df11ac3832f799aab7148ccf6cc9cff5b4))
* **deps:** bump home-assistant-js-websocket from 9.4.0 to 9.5.0 ([#1875](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1875)) ([dce2c38](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dce2c387a88589d13298dbd7645c2d0d7b2d1449))
* replace gulp with custom esbuild-based build script ([fef41e0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fef41e0750ad56f1b01fe070cff9dfbd7feaf6ea))
* **scripts:** remove unused editor compile script and update prepublish command to use build.js ([65bded6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/65bded65f17036b10c185f51cf9fd1cf9be636b9))
* update project dependencies to latest compatible versions ([a3c726c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a3c726cb580ea5247f1465837ddbca2f581315e2))


### Continuous Integration

* **dependabot:** correct formatting of update-types for ignored dependencies ([80e3e8e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/80e3e8e14c884f1b5360bb675652c5bd00c33ba6))
* **dependabot:** ignore specific dependencies that should not be auto-updated ([a3c726c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a3c726cb580ea5247f1465837ddbca2f581315e2))
* **publish:** add permissions for OIDC and content access ([c024aa3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c024aa3c310fb694b62b662dd930f59e4295caee))

## [0.78.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.78.1...v0.78.2) (2025-10-06)


### Bug Fixes

* **calendar:** handle calendar items without UID ([4888e67](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4888e67c75b2ce300da098f46bf84a52738bda2b)), closes [#1871](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1871)

## [0.78.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.78.0...v0.78.1) (2025-10-04)


### Bug Fixes

* **calendar:** stop duplicate events from being emitted ([621d682](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/621d6827e42b31cdcd4055a77e7c994026ff4fdf)), closes [#1870](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1870)


### Documentation

* **copilot-instructions:** streamline project overview and setup instructions ([099d552](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/099d55286f1b4c91ce68ea08dbaf58e49a79ba2a))
* **FAQ:** add installation instructions for specific version or downgrade ([332aa7b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/332aa7bb1e02058e0848d9309c1d8e3b5e71e0f2))
* **get-entities:** update condition property names to use snake_case ([5ef42c2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5ef42c2ab25ef5a640609087d610b7ed74af9e29)), closes [#1827](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1827)


### Code Refactoring

* **routes:** replace bonjour with bonjour-service for service discovery ([de7c26e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/de7c26eae6c6e9717185b6b349d3a95976b7b61c)), closes [#1786](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1786)

## [0.78.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.77.2...v0.78.0) (2025-09-29)


### ⚠ BREAKING CHANGES

* **calendar:** CalendarItem start and end are now stored as local ISO 8601 strings with timezone offsets. New boolean property isAllDay explicitly marks all-day events. Code interacting with CalendarItem objects may need to be updated.

### Features

* **calendar:** Add explicit isAllDay property ([37c8923](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/37c8923b305fcbec13f0877d5178487f7747fd28))
* **sensor:** add m/min speed unit ([9e9c42c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9e9c42cd6b4e10f67a02bfda72458e3a91e74868))


### Bug Fixes

* **calendar:** Correct all-day event end date and offset handling ([37c8923](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/37c8923b305fcbec13f0877d5178487f7747fd28))


### Documentation

* **development:** clean up local setup instructions by removing redundant lines ([49b3f38](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/49b3f38e1a465a03a02952237fe1367327f194aa))


### Code Refactoring

* **calendar:** implement EventQueue to manage queued calendar events ([2d8748b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2d8748b0c8a98d3342c8486b0f77bf24af742889))
* **calendar:** implement retryWithBackoff utility for http requests ([ef567cd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ef567cdcd1744a9a076881de80f8d40eef3dc4ef))
* **calendar:** implement SentEventCache to manage sent events and prevent requeuing ([e57c002](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e57c0025faf0dbaa3b81dc53ea51832f49064bc7))
* **calendar:** reorganize import statements for clarity ([4b7f010](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4b7f01050964a0d61070756e695b215d7b814888))
* **calendar:** replace hardcoded string with i18n translation ([eeab7a9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/eeab7a926ba6ffa83baa8203d9bf04895f49aa88))
* **calendar:** Simplify event handling and improve date utilities ([37c8923](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/37c8923b305fcbec13f0877d5178487f7747fd28))
* **calendar:** Strengthen typing ([37c8923](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/37c8923b305fcbec13f0877d5178487f7747fd28))
* **calendar:** update serialization key for all-day event to is_all_day_event ([acc41c1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/acc41c11ad82707c89777aa626b57df8683341a0))
* introduce CalendarEventType enum and replace other strings with enums ([ac48f6e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ac48f6e608bf805069cbb042a5028a7d87d41f59))
* **trigger-state:** extend DefaultMessage interface to inherit from NodeMessage ([e9709e3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e9709e39e48c2ad66f1ca88227ac953c91319866))
* update comparison logic to use ComparatorType and add unit tests for operators ([f586f4f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f586f4f940eef3447c12eb66e3fcc3cb446c78c8))
* update yargs usage to use helpers for argument parsing ([4cfa475](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4cfa4756cdb10700a204d33085e98ed4fa2dbaae))


### Tests

* **calendar:** Add comprehensive coverage ([37c8923](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/37c8923b305fcbec13f0877d5178487f7747fd28)), closes [#1373](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1373) [#1346](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1346) [#1302](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1302)


### Build System

* **deps-dev:** bump @rollup/plugin-typescript from 12.1.2 to 12.1.4 ([#1853](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1853)) ([61592c7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/61592c7d22ae49515c2e003f6624ed4441cac96c))
* **deps-dev:** bump @types/jquery from 3.5.32 to 3.5.33 ([#1844](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1844)) ([a0c279b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a0c279b8b1c88d0cf4272b637725eeff9674d87e))
* **deps-dev:** bump @types/jqueryui from 1.12.23 to 1.12.24 ([#1852](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1852)) ([cf22082](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cf22082480393f4e2a01a121096b5c270748384b))
* **deps-dev:** bump @types/lodash from 4.17.16 to 4.17.20 ([#1839](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1839)) ([057bed8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/057bed8480647a45104252568b3e93fe09037c84))
* **deps-dev:** bump @vitest/coverage-v8 from 3.2.3 to 3.2.4 ([#1868](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1868)) ([73b3e78](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/73b3e78311fcf1d77b38fe881a8e42f3ec3bc510))
* **deps-dev:** bump autoprefixer from 10.4.20 to 10.4.21 ([#1865](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1865)) ([291d070](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/291d070fea8de40f671bff68818ad17106833a3f))
* **deps-dev:** bump browser-sync from 3.0.3 to 3.0.4 ([#1858](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1858)) ([4775e3f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4775e3fd9e50f5e466176a7d034578a8803320ab))
* **deps-dev:** bump eslint-plugin-import from 2.31.0 to 2.32.0 ([#1857](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1857)) ([fb114e2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fb114e2581b936c1353020d202df092617697fa3))
* **deps-dev:** bump gulp from 5.0.0 to 5.0.1 ([#1845](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1845)) ([3f7e33a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3f7e33a05ab2a1b4986c209a2214f8fb03fb72df))
* **deps-dev:** bump nock from 14.0.1 to 14.0.10 ([#1847](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1847)) ([509e087](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/509e08781d08270a6699132e405218cbfe31c238))
* **deps-dev:** bump node-red from 4.0.9 to 4.1.0 ([#1842](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1842)) ([07b5921](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/07b5921deda7bcb364bca33e52b8f7388d3ccded))
* **deps-dev:** bump postcss from 8.5.3 to 8.5.6 ([#1838](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1838)) ([3e9f575](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3e9f5758f10d1f247e36fa104cf64a2b7e57c35f))
* **deps-dev:** bump prettier from 3.5.2 to 3.6.2 ([#1859](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1859)) ([aa2f37d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/aa2f37d499c6788f8ed6568c77476c096a59734e))
* **deps-dev:** bump rollup from 4.34.8 to 4.52.3 ([#1867](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1867)) ([6bb1b23](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6bb1b23ccfeaf3db8aae130c0e6266bfad88ec72))
* **deps-dev:** bump sass from 1.85.0 to 1.93.2 ([#1864](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1864)) ([8a08d3d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8a08d3d5a7f70f3938c16d88d09c64324fb1a668))
* **deps-dev:** bump typescript from 5.7.3 to 5.9.2 ([#1843](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1843)) ([f3ef5d6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f3ef5d6cebe3f927cd0ed991db194bf145c4f04e))
* **deps-dev:** bump vue from 3.5.13 to 3.5.21 ([#1856](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1856)) ([bf5f5d7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bf5f5d785cd8fa7bba032fb0e590348ad55cbe84))
* **deps-dev:** bump vue from 3.5.21 to 3.5.22 ([#1866](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1866)) ([15a77d7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/15a77d7e1fc7b9b6cb107107f7d41a840d8d90dc))
* **deps-dev:** bump yargs from 17.7.2 to 18.0.0 ([#1861](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1861)) ([74800e8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/74800e8b2a44c2680efd54914d45bcc57df488df))
* **deps:** bump actions/checkout from 4 to 5 ([#1831](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1831)) ([88b31de](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/88b31de1937189ce87a61a7a1aeee937490425a6))
* **deps:** bump actions/github-script from 7 to 8 ([#1833](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1833)) ([5420bef](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5420bef82d453ffef9e65c2b763437c3357b9918))
* **deps:** bump actions/setup-node from 4 to 5 ([#1832](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1832)) ([674d29a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/674d29aab126ad8c5adf7fac2bc08077773dbf3c))
* **deps:** bump actions/stale from 9 to 10 ([#1834](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1834)) ([1abe785](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1abe7850c0279b7ce6df5c8e0975d41437fde75b))
* **deps:** bump axios from 1.9.0 to 1.12.0 ([#1835](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1835)) ([be617c8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/be617c85ab714915750a9ae706a03d472b15a8f4))
* **deps:** bump debug from 4.4.0 to 4.4.3 ([#1840](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1840)) ([693e8ad](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/693e8adbd16419dd0c0693b870dab7cf4d038684))
* **deps:** bump selectn from 1.1.2 to 1.3.0 ([#1854](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1854)) ([40b24ad](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/40b24ad1109261bc0f855550376f4b1254fc60d5))
* **deps:** bump ws and @types/ws ([#1846](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1846)) ([ec5cb63](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ec5cb636d68dd2321cfd8a3145b35ab0677a8cac))


### Continuous Integration

* Add comprehensive Copilot instructions for repository onboarding ([#1849](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1849)) ([70931f8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/70931f8f94ec6a1cd785a8996297183aaf459073))
* correct action reference for release-please ([d87582f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d87582f01beac39bd02605e59b7c0c5a21795d21))
* **prerelease:** update workflow to allow manual prerelease with branch and label inputs ([f1edd9f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f1edd9fe5cc3a1e63719a55074b9b3dc26a8c232))
* **release-please:** reorder changelog sections to include 'chore' after 'ci' ([879b4c1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/879b4c12c98ad0bd7c5609af2a78bd676cbdd6aa))
* update Node.js and Node-RED versions in CI matrix ([929c31e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/929c31ea9bb5b3371eb139a16504592b3d0f68f3))


### Miscellaneous Chores

* **calendar:** Clean up editor UI ([37c8923](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/37c8923b305fcbec13f0877d5178487f7747fd28))
* remove unused .coderabbit.yaml configuration file ([7687ba5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7687ba5e06095185b9ec33ca0eaa3c689b42c1f0))
* update release-please configuration to include changelog sections ([ba2760b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ba2760b46aa094b73de4762d929838d754ca43d7))

## [0.77.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.77.1...v0.77.2) (2025-07-04)


### Bug Fixes

* adjust layout and styling for notification issues ([5b2745a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5b2745a2489821df278bfec9b4d79f3e55bd1ce8)), closes [#1785](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1785)

## [0.77.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.77.0...v0.77.1) (2025-06-20)


### Bug Fixes

* **JSONataService:** return all cached entity states when $entities() is called without args ([3067f45](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3067f45e840f1f0cbc2b3c4691af095ee54c4172)), closes [#1820](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1820)

## [0.77.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.76.0...v0.77.0) (2025-06-10)


### Features

* **sensor:** Add mm/s and in/s in speed ([5eb85c1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5eb85c17ac00457f4ec75393823bddb1bc6b9ce6))

## [0.76.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.75.0...v0.76.0) (2025-06-06)


### ⚠ BREAKING CHANGES

* Updated the minimum required Home Assistant version to 2024.3.0 in the README to ensure compatibility with the label and floor registries introduced in this version. This update should have been made with the release of version 0.66.0.

### Features

* **sensor:** add 'ms' and 'µs' to duration units ([0dbb5f9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0dbb5f9d3643b45f2fac4a2d8e58998d5ea9bc90))


### Documentation

* update Home Assistant version requirement to v2024.3 ([9b8ac19](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9b8ac19687179ba2959ef97e656b322c79028132)), closes [#1707](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1707)

## [0.75.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.74.2...v0.75.0) (2024-12-31)


### Features

* **sensor:** add new device classes and units of measurement for area, blood glucose concentration, conductivity, potential hydrogen, and volume flow rate ([0e621aa](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0e621aac6135252f6ff5ef59b3c05defb97b59a4)), closes [#1710](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1710)


### Bug Fixes

* **action:** remove unnecessary toLowerCase conversion for action value ([64a200e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/64a200e946ce9563d811a031940cd9276c860fc4)), closes [#1697](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1697)
* **get-entities:** simplify label checks and improve entity label matching logic ([da3c15a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/da3c15a49a9fb30cd54ba701d5a23b36242d3a83)), closes [#1686](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1686)
* update node type check in issueCheck function to GetHistory ([1c80b72](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1c80b72478ffa4c3e7e65b3be7bcb277a9fbad4b))

## [0.74.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.74.1...v0.74.2) (2024-10-24)


### Miscellaneous Chores

* release 0.74.2 ([cb4eb60](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cb4eb6020bf412e7130fa49cb74d1b48b273f8a5))

## [0.74.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.74.0...v0.74.1) (2024-10-09)


### Bug Fixes

* **action:** ensure data field is not merged when input block is enabled ([ef6e47b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ef6e47b261911e9c9afa78d68f0305c68f12d933)), closes [#1641](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1641)

## [0.74.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.73.0...v0.74.0) (2024-10-07)


### Features

* slovak translation ([623d75b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/623d75bbb0a964050feabcc980b316a318716b8a))


### Bug Fixes

* **action:** preserve domain and service while addressing deprecated notice ([613e505](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/613e505efae0ed750662cf4ee32972051f19ad5d)), closes [#1622](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1622)
* **api:** Await websocket send in ApiController ([3319bf4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3319bf4c1cb517c0da8779e093c0c64b9c4cd1ba))
* **fire-event:** Handle errors when sending events via websocket ([38167fc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/38167fcf7cd4410ba51c5cb7ac452d848e18f02b))
* **integration:** Handle errors when sending and unregistering entities ([cb72c3f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cb72c3f8e4fd2c8eef29836e8cd4a95577f94417))
* **time:** Improve handling of  cronjobs creation ([680227a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/680227aa4a7d96ea3b8ecacafc9e0aa128ed6e33)), closes [#1490](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1490)

## [0.73.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.72.4...v0.73.0) (2024-09-19)


### Features

* **time:** Added option to allow past date inputs without throwing errors ([a1e16ee](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a1e16ee6f16bb4701165477be2b649ce27eb4620))


### Bug Fixes

* **time:** Resolve "Date in past. Will never be fired." error for valid dates ([a1e16ee](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a1e16ee6f16bb4701165477be2b649ce27eb4620)), closes [#1575](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1575)

## [0.72.4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.72.3...v0.72.4) (2024-09-16)


### Bug Fixes

* **socialbar:** replace Discord button link with permanent invite code ([a1a4016](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a1a40166606ca75bedf12a3817ebb945c62bd642))
* **socialbar:** update Discord button link to new URL ([3adc8c5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3adc8c5381c48837f7556d6361bfca20994149f9))

## [0.72.3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.72.2...v0.72.3) (2024-09-16)


### Bug Fixes

* **comms:** update stateChanged handling to use HassEntity and prevent null entries ([fc62241](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fc6224150918e8241642d6c8bfc92a7be42cc328))
* **diagnostics:** correctly fetch and display addon version ([c26c7ee](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c26c7eed945fa60b1f5b6b598315fd04a4e3476c))

## [0.72.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.72.1...v0.72.2) (2024-09-12)


### Bug Fixes

* Update virtual-select.ts to handle null attributes in createSelectOptions function ([557271c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/557271ca46109fb7d4b05b5e64545efe22a0171f))

## [0.72.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.72.0...v0.72.1) (2024-09-12)


### Bug Fixes

* ensure comms throttle works as intended ([4065746](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/40657466feef85588bfbd531ebcb3da789bebb82))

## [0.72.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.71.0...v0.72.0) (2024-09-11)


### Features

* **sentence:** Add support for custom responses in the sentence node ([bdfcd95](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bdfcd95574982168f315b3e6152f6d578582fda7))

## [0.71.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.70.0...v0.71.0) (2024-09-09)


### Features

* **number:** Promote number node from beta to stable ([f235081](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f235081b9ca7f22401bd0bbba0e837b7422efa27))
* **select:** Promote select node from beta to stable ([f235081](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f235081b9ca7f22401bd0bbba0e837b7422efa27))
* **text:** Promote text node from beta to stable ([f235081](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f235081b9ca7f22401bd0bbba0e837b7422efa27))
* **time-entity:** Promote time-entity node from beta to stable ([f235081](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f235081b9ca7f22401bd0bbba0e837b7422efa27))


### Bug Fixes

* **get-entities:** Add timeSinceChangedMs to the states before condition checks ([5036246](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/50362467ee935eaffa15ea60116ede95b4ed854d))

## [0.70.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.69.1...v0.70.0) (2024-09-09)


### Features

* **action:** Add option to block input overrides in action nodes ([8dd947f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8dd947f140aa21cbd545d5064bcdd38698c85d11)), closes [#1489](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1489)
* **number:** Add "Expose as" option for Listening mode in number node ([e7441e1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e7441e1b339193426ef2b1abdc498a42951cef11))
* **select:** Add "Expose as" option for Listening mode in select node ([8dfffb3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8dfffb3a2ca475c68539ea2d92786f0b529c3685))
* **text:** Add "Expose as" option for Listening mode in text node ([60d69d2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/60d69d2a4ad262b47b921e67db273fdbd89d6b0f))
* **time-entity:** Add "Expose as" option for Listening mode in time-entity node ([7ae8c09](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7ae8c0950f6a9a40aa0a5ee65fc897700db52334))

## [0.69.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.69.0...v0.69.1) (2024-09-06)


### Bug Fixes

* **issues:** gracefully skip unparseable data ([f6e192d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f6e192d5ef9466856a9ed68336a154b3b4e44c22))

## [0.69.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.68.10...v0.69.0) (2024-09-06)


### Features

* **issues:** Validate entity_id placement within the correct property for the action node ([eef3717](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/eef371778ca6da9ee569181087f90328bec64533))

## [0.68.10](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.68.9...v0.68.10) (2024-09-05)


### Bug Fixes

* **issues:** Target "all" for an entity id valid ([3e31f65](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3e31f65ee35794e62a0ecf53abef7a8d3c3efdd4))

## [0.68.9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.68.8...v0.68.9) (2024-09-01)


### Bug Fixes

* **issues:** Ignore nodes when in a disabled tab ([85589ba](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/85589ba81c0d28572aa13e98eadc400ff75a5845))

## [0.68.8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.68.7...v0.68.8) (2024-08-30)


### Bug Fixes

* Add null check for new_state in TriggerStateController and ZoneController ([5258e4a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5258e4a76f7a6a11e79c6742c3ead32656017c38))
* **wait-until:** Handle undefined entity in timeSinceChangedMs calculation ([0512e1f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0512e1ff0eb25dd435aedb45b2391046f53e62d5)), closes [#1519](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1519)

## [0.68.7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.68.6...v0.68.7) (2024-08-29)


### Bug Fixes

* **wait-until:** Add null check for new_state in WaitUntilController ([b526b00](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b526b007fe713c0fa66b91a70ea48996bc54e337))

## [0.68.6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.68.5...v0.68.6) (2024-08-28)


### Bug Fixes

* **action:** Ensure label displays only once ([37c143d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/37c143d5c1e001e00792d4f2fcf459a304192251))

## [0.68.5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.68.4...v0.68.5) (2024-08-28)


### Bug Fixes

* **action:** Fix target labels to include device/area labels ([23f0c72](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/23f0c7205045a7a15ac7bf21a74f050fd3731c70))

## [0.68.4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.68.3...v0.68.4) (2024-08-28)


### Bug Fixes

* **issues:** Fix possible memory leak from event listeners ([929a309](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/929a309b2e38825443c554cb0c93361d6f54279d))

## [0.68.3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.68.2...v0.68.3) (2024-08-28)


### Bug Fixes

* **issues:** Wait until HA is in running state to check issues ([fdda4fd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fdda4fd7916dcf44a45d61acd91e577e72922d0b))

## [0.68.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.68.1...v0.68.2) (2024-08-27)


### Bug Fixes

* **get-entities:** Set condition value type when editor is opened ([1661310](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1661310daa329eafc0bc1690029114f56776ca23)), closes [#1507](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1507)

## [0.68.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.68.0...v0.68.1) (2024-08-27)


### Bug Fixes

* **action:** correctly apply bitmask for supported features ([e4d4e97](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e4d4e979747d0ceaec29b0f5067ef33ef0f8719c))
* **issues:** Ignore all disabled nodes ([526504a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/526504ab538a80e2fa366df0f6f6f4eabc15764f))

## [0.68.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.67.2...v0.68.0) (2024-08-26)


### ⚠ BREAKING CHANGES

* Dropping support for node v16

### Features

* **issues:** Implement issue detection for Home Assistant nodes ([61eb103](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/61eb103f205e26604e0148d230971dffca55ce7e))


### Bug Fixes

* Fix ID selector to include state only entities ([8057dd7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8057dd7f9a0f3c544b190607d27da45a1a59dd73))


### Documentation

* Update node version to 18 ([f0c5f3d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f0c5f3d34b0f62f125f78450d57dd520bbafb810))

## [0.67.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.67.1...v0.67.2) (2024-08-18)


### Bug Fixes

* **get-entities:** Iterate over 'states' table to retrieve all entities ([64a1d02](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/64a1d02e6cee6372fda904e9679aa219a95920a4)), closes [#1481](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1481)

## [0.67.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.67.0...v0.67.1) (2024-08-18)


### Bug Fixes

* **get-entities:** Default to state_object for conditions ([b9631a2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b9631a22ea26b228a669c280bb49858136ebe0bb)), closes [#1478](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1478)

## [0.67.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.66.1...v0.67.0) (2024-08-17)


### Features

* **action:** Add filters to ID selectors ([8d34e43](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8d34e43aba5501119df1c6e6f173d7c95e3e9a99))

## [0.66.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.66.0...v0.66.1) (2024-08-17)


### Bug Fixes

* Move entity_id from target field to data field ([1ae771d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1ae771d2551b008dea9c201e257d63f6fe91d9f2))

## [0.66.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.65.1...v0.66.0) (2024-08-16)


### ⚠ BREAKING CHANGES

* Entity IDs incorrectly placed in `targets.entity_id` instead of `data.entity_id` will now trigger errors.
* **wait-until:** If a wait-until node times out and the entity selector has multiple entities, the output property 'entity' will have an undefined value.
* **device:** Fix device action to send entity to HA
* **action:** The call-service node has been renamed to the action node. The domain and service input properties are deprecated and will be removed in version 1.0. Please use the action property instead.

### Features

* **action:** Add selector for floor and label ([20e08ab](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/20e08aba4fd34ff58f7d75feb9df241ac8a6cccf))
* Add support for floors and labels ([36c2c9d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/36c2c9d66ec5bfd8e5e588f5bd97b7a0fd288670))
* **api:** Add DELETE and PUT methods to the API node ([7bba5af](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7bba5af90238001e3120117d54ac0fab5fdfb1b6)), closes [#1435](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1435)
* **events-state:** Update event state listener to allow listening to multiple types ([57a8ab7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/57a8ab7845fb28d0ff082ebf67818130551ea27a))
* **get-entities:** Add device/area/floor/label conditions ([b194eb0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b194eb0a1695bdb1390fc10fe684204b5ecaf311))
* **trigger-state:** Update listener to allow listening to multiple types at once ([a14a7f3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a14a7f338ad18d709cdb9d5dfd88ae22a628e043))
* **wait-until:** Update wait-until listener to allow listening to multiple types ([d24b604](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d24b6043a254b5fea208130aa10e787cb15563f9)), closes [#919](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/919)


### Bug Fixes

* **action:** Fix sent data to output sent data and not the data field only ([30b15a7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/30b15a7a22ae69a7df6c2db8d71b3d74ded24354))
* **device:** Fix device action to send entity to HA ([48cfa54](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/48cfa545ca34e1d6afe9c21992f2c8fab76b1eb7))
* **device:** Fix device node losing trigger id ([48cfa54](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/48cfa545ca34e1d6afe9c21992f2c8fab76b1eb7))
* **trigger-state:** Use post migrated config for event triggers ([b841734](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b841734d70951414393f45fd8da035fcd4b5e0ee))


### Reverts

* "fix(call-service): Merge target data into service data before sending to HA" ([5960d09](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5960d0991754fb2a6977308fd04eaefbdbfc099b))

## [0.65.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.65.0...v0.65.1) (2024-06-26)


### Bug Fixes

* Add event listeners for entity type selection for NR 4.0 ([9ea63cf](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9ea63cf36e0031fffba5d4b07d4e77c75ff9b896))

## [0.65.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.64.0...v0.65.0) (2024-06-03)


### ⚠ BREAKING CHANGES

* **fire-event:** Mustache templates or JSONata expression being passed into the fire-event node will no longer be rendered

### Bug Fixes

* **fire-event:** Only render templates/expressions when not from message input ([16e8e22](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/16e8e225e2fb1431bff899b0210fe0644e3e272a))

## [0.64.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.63.2...v0.64.0) (2024-04-12)


### Features

* **sentence:** Add device id to output properties ([8f1ccd9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8f1ccd9c6c9157a1a9c3537703763c2e3c8e1dd4))


### Bug Fixes

* Fix diagnostics info to not show undefined for addon version ([1fda39f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1fda39f6469bfa6c4023dbf72a3801f4b8b2a3aa))

## [0.63.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.63.1...v0.63.2) (2024-04-08)


### Bug Fixes

* **sensor:** Fix options mapping in sensor node ([15f2920](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/15f292076131dd215d7173cd5644b111f6d802e6))

## [0.63.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.63.0...v0.63.1) (2024-03-15)


### Bug Fixes

* Fix diagnostics fetch to use relative url ([127e4f8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/127e4f890f00f15a081a1fc99be814c64c352c04))

## [0.63.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.62.3...v0.63.0) (2024-02-10)


### Features

* **calendar:** Implement Calendar Event Trigger Node ([f5a183c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f5a183c77fe23ef24820763f48aaf41a8706fce5))

## [0.62.3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.62.2...v0.62.3) (2024-01-09)


### Bug Fixes

* **call-service:** Allow call service to work prior to HA 2023.12 ([92c7a3f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/92c7a3f723faa2138de03d914f3b16f42921a210))
* **call-service:** Allow the call-service input to accept strings in target properties ([f86e2c6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f86e2c67b96379165809254cc49a0fae916fbb88)), closes [#1247](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1247)
* **call-service:** Don't throw error if mergeContext is undefined ([7388c45](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7388c45f8698fda1fb65fd96363076d5352ec751))
* **call-service:** Fix merge context merge order ([e2f2ac8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e2f2ac80112d1d38c65d74b7cc0e8d6554e46d65))
* **call-service:** Merge target data into service data before sending to HA ([60f55f2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/60f55f24844d2c617323232b04be8084dbfd0943)), closes [#1248](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1248) [#1245](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1245)
* Fix TS types ([b805cf8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b805cf881a60e41729afeea9e7d5b356c3c5a2d0))
* **get-history:** Fix input validation so relativeTime can be empty ([05e519f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/05e519f8475bf1fafb0581eb3133ae88fbe57c01)), closes [#1239](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1239)
* **sidebar:** Use correct editor type for config node ([007627f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/007627fd2e9daf5dadc6a4dd9e6f2037fe70b97f)), closes [#1237](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1237)
* **time:** Fix breaking changes from cron package ([5cf6d5b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5cf6d5b4f2e8f06cccb8ebde8acceb7ccee1382e))

## [0.62.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.62.1...v0.62.2) (2023-12-13)


### Bug Fixes

* Throw error if HA version doesn't meet requirement ([6d84f0c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6d84f0c2a4b039d22b3d836313a1d975453bcd5a))

## [0.62.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/node-red-contrib-home-assistant-websocket-v0.62.0...node-red-contrib-home-assistant-websocket-v0.62.1) (2023-12-13)


### Bug Fixes

* Add a version file for diagnostics ([ad9f694](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ad9f6942dc0da52e6e0a7fc50a17a967b8a64792))
* Use the correct package.json file for node version ([11abb05](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/11abb0507e1c99c2a6678f2aaa83b45de67318e1))


### Miscellaneous Chores

* release 0.62.0 ([d92d2d6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d92d2d67006287f2ee3cfc60552793d69d2ed3b2))
* release 0.62.1 ([9f50a91](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9f50a91fac04e713955accb9a1144178c16e766d))

## [0.62.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.61.1...v0.62.0) (2023-12-12)


### Features

* **sidebar:** Add Home Assistant sidebar ([2da26cb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2da26cb3ffc268b18068f0d73ed5ccd0c304606d))

## [0.61.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.61.0...v0.61.1) (2023-12-11)


### Bug Fixes

* **fire-event:** Fix the validation of the data field ([483ab69](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/483ab699733e6d784e276c061898e706c66dcbe6)), closes [#1189](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1189)

## [0.61.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.60.1...v0.61.0) (2023-12-10)


### ⚠ BREAKING CHANGES

* Require Node-RED version 3.1.1+

### Bug Fixes

* Require Node-RED version 3.1.1+ ([78fdb35](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/78fdb352b79419d2bb51838d285c986ceb38d802))

## [0.60.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.60.0...v0.60.1) (2023-12-10)


### Bug Fixes

* Allow data fields to be empty ([885a310](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/885a310431e23b801bbd3b6395afc860eb61739b)), closes [#1183](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1183)

## [0.60.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.59.0...v0.60.0) (2023-12-09)


### ⚠ BREAKING CHANGES

* Require Home Assistant 2023.12+
* **call-service:** Requests Home Assistant 2023.12+
* **get-history:** All message inputs are required to be under msg.payload others have been removed. Current ones have been changed to camelcase to follow other nodes. Message ouputs msg.startdate, msg.enddate, msg.entity_id have been removed.

### Features

* **call-service:** Handle response data from service calls ([#1166](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1166)) ([31bfbe0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/31bfbe01cf584d47b490511c6ea21910c26f678a))


### Bug Fixes

* **get-history:** fix to work with regex entity ids ([3e3dc05](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3e3dc0566a318a7d959a09c4fa6d05c96e070301)), closes [#924](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/924)


### Miscellaneous Chores

* Require Home Assistant 2023.12+ ([#1168](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1168)) ([e481b67](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e481b67c1958b7ac881df9840744df88d20ea66b))

## [0.59.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.58.2...v0.59.0) (2023-11-11)


### Features

* Add area and device helpers to JSONata ([8875d0f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8875d0f9c011231b0336f3c103e8de4fe1602b50))


### Bug Fixes

* Merge existing HA settings before saving ([e44cfaf](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e44cfaffd258d1187133682c95a682198a02f6bd)), closes [#1147](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1147)

## [0.58.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.58.1...v0.58.2) (2023-11-10)


### Bug Fixes

* **select:** Fix validation of option ([68b8f2f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/68b8f2f0841f52d54f4cdb5c8931164f10aca35e)), closes [#1145](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1145)

## [0.58.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.58.0...v0.58.1) (2023-11-07)


### Bug Fixes

* **get-entities:** Only include entities that meet all the conditions ([1c69dd3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1c69dd38c1b17773af35f2b5bc1ce6e06c1d12d7))

## [0.58.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.57.4...v0.58.0) (2023-11-07)


### ⚠ BREAKING CHANGES

* **switch:** When use the service nodered.trigger the message object will to merge at the top level. Before it was added at msg.payload

### Bug Fixes

* **get-entities:** Handle JSONata error in rules ([cbc1f48](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cbc1f489ba82305bd10cc562f476d0eae29acef2)), closes [#1130](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1130)
* Remove config from entity category ([19e16f2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/19e16f22221f66a2c4c16c3b0c57ac895af65848))
* **switch:** Insert trigger message in top level not in payload ([5762f49](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5762f49acfd1c924c7b778e1b1e181ad183e811d))
* **wait-until:** Handle non existent entities ([a524e45](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a524e45df2cdb44345e25421aae561c32c5a2bf5)), closes [#1127](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1127)

## [0.57.4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.57.3...v0.57.4) (2023-10-11)


### Bug Fixes

* **trigger-state:** Fix migration from 2 to 3 to use correct state type value ([af6664f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/af6664f7a7e64fc5a3ef6e501ed4b9571efccb06))

## [0.57.3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.57.2...v0.57.3) (2023-10-09)


### Bug Fixes

* **event-state:** Handle errors through for initial connection ([e460713](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e460713311db3cf8d562cc1552f3c5fbef1a1d2b)), closes [#1102](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1102)
* **poll-state:** Handle errors through for initial connection ([e460713](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e460713311db3cf8d562cc1552f3c5fbef1a1d2b))
* **trigger-state:** Handle errors through for initial connection ([e460713](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e460713311db3cf8d562cc1552f3c5fbef1a1d2b))

## [0.57.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.57.1...v0.57.2) (2023-10-06)


### Bug Fixes

* **number:** Save changes made in HA ([9975266](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/99752666830c44579ee4654eb108c8cc4ca7f43c))
* **select:** Save changes made in HA ([9975266](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/99752666830c44579ee4654eb108c8cc4ca7f43c)), closes [#1100](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1100)
* **text:** Save changes made in HA ([9975266](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/99752666830c44579ee4654eb108c8cc4ca7f43c))
* **time-entity:** Save changes made in HA ([9975266](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/99752666830c44579ee4654eb108c8cc4ca7f43c))

## [0.57.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.57.0...v0.57.1) (2023-10-03)


### Bug Fixes

* **trigger-state:** Handle missing entity errors ([4805cc3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4805cc394de2bbc46d3ab432895b1d595c2faf26)), closes [#1096](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1096)

## [0.57.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.56.1...v0.57.0) (2023-10-02)


### ⚠ BREAKING CHANGES

* Rename websocket type for device action/trigger
* Message type change for device actions. Requires updated companion component.
* **device:** Expose as won't work until manually converted in the Node-RED UI. Device node requires minimum 2.2.1 of hass-node-red.
* **poll-state:** drop support for entity.timeSinceChanged
* **events-state:** Change expose as to use entity config
* **events-state:** Expose as won't work until manually converted in the Node-RED UI
* **zone:** Expose as won't work until manually converted in the Node-RED UI
* Expose as trigger no longer handles condition validation. It will only pass on the message sent through the service call and which outputs are selected.

### Features

* Add expose as ([8c7991c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8c7991c5d5a69a2181db53af2ee7e251e22a1291))
* Add expose as controller ([a50590c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a50590c7ad45c5f571d4e5448b6b5d9579ae2451))
* **poll-state:** Add output properties ([13de0d7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/13de0d7ea9a59da1dd2021351afe07678f6309d1))
* **webhook:** Add expose as ([8ee8ba4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8ee8ba4e7e29a667f35d3ee8f00da4a25d17db8c))


### Bug Fixes

* **binary-sensor:** Handle async for attributes ([240de61](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/240de610230d2fdbe57f56c9e607a24e47c21a77)), closes [#1079](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1079)
* Change evaluateJSONataExpression  to use callback ([#1063](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1063)) ([5e74756](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5e74756d9f9cc3f9e78a9d87856c53aa70bb1f14)), closes [#898](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/898)
* Default isEnable to true ([39c8b03](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/39c8b03e345cd21a9b7155cf059ed9ccbea17f65))
* Fix duplication of nodes when converting expose as ([39c8b03](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/39c8b03e345cd21a9b7155cf059ed9ccbea17f65))
* Fix isTranslationKey to include __ ([ae14702](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ae14702aaa743c6c6bf185899590431167b0ec7c))
* Fix trigger service so zero sends to all paths ([a2697b2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a2697b2e578d98bdd190dafa53a93dce6161e00a))
* **get-entities:** Handle async reduce ([2652acb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2652acb0ae6099713a8337b6de5d3749b914f5c3))
* Handle translation keys that aren't strings ([da96c65](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/da96c65eeebc363319e47a7e88cb3f65b5fcfc31))
* Only render expose as when necessary ([6fbe53d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6fbe53d2c5ae0ca349d1dfc50e44523517113434))
* Only translate when it is looks like a key ([a6f0f36](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a6f0f36dfe09f70ef76fa0a840128dc85ea025d1))
* **scrubber:** Add all current HA nodes to scrubber ([4b12a49](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4b12a4979ef6ce55b6c58bee171d63be86c60bf0))
* **sensor:** Handle async for attributes ([240de61](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/240de610230d2fdbe57f56c9e607a24e47c21a77))
* **sentence:** Sentence node requires hass-node-red v2.2+ ([4449d9b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4449d9b8460c4662a0c3d1077d4a23342ab60f33))
* Show the correct error message not unknown ([e598b92](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e598b92f8ca88d38a277fdbf3f1105fc7c044ff3))
* **tag:** Listen for correct event ([0fc163d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0fc163de64bb820886395405d8ddd7939483c4d7))
* **time:** Handle onStateChanged errors ([8365b5a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8365b5aa21ae091fad1c730eb3a8ab1b72c25409))
* **time:** Stop status message from getting cut off ([855de64](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/855de642e581743f62b26029fab56c8a3b2b2e13))
* **trigger-state:** Fix migrations for version 3 ([4cbbb46](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4cbbb468b5c58a649b00db93bc1e68f0dda05d36))
* **trigger-state:** Only output custom ouputs with valid conditions ([7d123fd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7d123fd25ed845ab9d6bf975ae36943b5784e241))


### Miscellaneous Chores

* Fix misspelling ([d4c4349](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d4c4349bd3d9251ecb50028f655bdcf1360113b9))
* Rename websocket type for device action/trigger ([d4c4349](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d4c4349bd3d9251ecb50028f655bdcf1360113b9))


### Code Refactoring

* **device:** Change expose as to use entity config ([67756d1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/67756d17535349eb54065a747035c3408820c58c))
* **events-state:** Change expose as to use entity config ([2013080](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2013080dd99ec3105a0640c18bc3426b9590dad4))
* **events-state:** Convert controller to Typescript ([2013080](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2013080dd99ec3105a0640c18bc3426b9590dad4))
* Expose as trigger only passes on a message payload ([#1019](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1019)) ([3774f8c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3774f8c6934f3d9985575d85a3e8f92e0326f43f))
* **poll-state:** Convert controller to typescript ([13de0d7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/13de0d7ea9a59da1dd2021351afe07678f6309d1))
* **zone:** Convert controller to Typescript ([16bd3eb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/16bd3eb25fa5734b3b23d33ca8bc3f34521de0d9))

## [0.56.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.56.0...v0.56.1) (2023-08-22)


### Bug Fixes

* Handle older version of HA for entity registry ([5dec130](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5dec13058414a68cfe4d3351433225b383ff9bd3)), closes [#1030](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1030)

## [0.56.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.55.1...v0.56.0) (2023-08-09)


### Features

* **sentence:** Add response data for wildcards ([3f31af6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3f31af6a53f69f71535cd7af087dbc3c12c8a18b))
* **sentense:** Add customizable response field ([c395a3f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c395a3f3a57a1877d1d2e8f2d481c9a4ad8b39b3))


### Bug Fixes

* Fix duplication of expose as trigger events ([53ac02e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/53ac02eb54b2e1e43bc61a2459aed1aeea4d3cc6))
* Use error handler for event class ([#1018](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/1018)) ([b009362](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b009362ea3b1fff44d0030d68cef335a04056bbe))

## [0.55.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.55.0...v0.55.1) (2023-07-18)


### Bug Fixes

* **poll-state:** Fix i18n labels ([13c8ad8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/13c8ad8b24868aa387650aef79461bc00b2cb928)), closes [#995](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/995)

## [0.55.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.54.0...v0.55.0) (2023-07-18)


### Features

* **time-entity:** Add time entity node ([ae190fd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ae190fd1561bd9affb516c1f5f7ac262b5be8cad))


### Bug Fixes

* **number:** Fix removing of entity listeners ([3cad0da](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3cad0dab80313df1dfad190debf45784c328cd54))
* **select:** Fix removing of entity listeners ([3cad0da](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3cad0dab80313df1dfad190debf45784c328cd54))
* **text:** Fix removing of entity listeners ([3cad0da](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3cad0dab80313df1dfad190debf45784c328cd54))
* **time-entity:** Fix mislabeled locale strings ([e898c6d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e898c6da65ed8f25c989ac2e0618858847ff58d7))


### Performance Improvements

* Use entity registry for display it has smaller payload ([d630751](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d630751c1274660150a85d8fa1d5243cc4096dc5))

## [0.54.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.53.1...v0.54.0) (2023-07-16)


### Features

* **number:** Add get mode ([9e1493c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9e1493cb8b2d92a6027c067ff3a0c3311eea7d46))
* **select:** Add get mode ([9e1493c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9e1493cb8b2d92a6027c067ff3a0c3311eea7d46))
* **text:** Add get mode ([9e1493c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9e1493cb8b2d92a6027c067ff3a0c3311eea7d46))


### Bug Fixes

* Only log connected closed once ([59bae23](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/59bae23eca6e758ebb9d37042be41ab1c71966c1))

## [0.53.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.53.0...v0.53.1) (2023-07-12)


### Bug Fixes

* **switch:** Change to strict checking of payload for onTrigger ([6c1a795](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6c1a795ae4fdc14ba28c450764603b4245285b6a)), closes [#983](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/983)

## [0.53.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.52.0...v0.53.0) (2023-07-12)


### Features

* **webhook:** Add allowed methods to webhooks ([48ebdd8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/48ebdd8008f56ae3bbd8d7b938a8a0ec53c60149))


### Bug Fixes

* **sentence:** Catch error from custom outputs ([867289a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/867289a6bfb3bdc77adfa1756adc5489f30e6983))

## [0.52.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.51.1...v0.52.0) (2023-07-12)


### Features

* **sentence:** Add sentence trigger node ([1ebf3a8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1ebf3a8d2e6bed004d1573d87a911052f23e46f5))

## [0.51.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.51.0...v0.51.1) (2023-07-06)


### Bug Fixes

* Fix integration not sending previous state when registering entity ([3cbe491](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3cbe4919efd7f00539b94d892fa7c183ad5bd1f8)), closes [#973](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/973)
* Handle promise rejections ([7c28dc7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7c28dc75459937de0d5423eb69de774f58e74299)), closes [#757](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/757)

## [0.51.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.50.0...v0.51.0) (2023-07-05)


### Features

* **select:** Add select entity node ([e892060](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e8920606391b07dc27fe8c17ddc0d49c43b2ddcb))


### Bug Fixes

* **text:** Fix schema for the input to allow strings ([32a5c4d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/32a5c4de79c886c665ae3a63a6b7d11402d838b0))

## [0.50.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.49.1...v0.50.0) (2023-07-03)


### Features

* **number:** Add number node ([64d3ce6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/64d3ce6509a6b96c1095d68e68227c5202e1e125))
* **number:** Add output to node when value changes in HA ([ec51cab](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ec51cab9cf2e6e890f45ee857347c044aa390915))
* **text:** Add output to node when value changes in HA ([ec51cab](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ec51cab9cf2e6e890f45ee857347c044aa390915))
* **text:** Add text node ([2474a44](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2474a448bde442d6acc482900bdce672c8e58f9e))

## [0.49.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.49.0...v0.49.1) (2023-04-07)


### Bug Fixes

* **button:** Remove event listeners when node is deployed ([e646f1d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e646f1dfd6bec52dfa62e1d4ece827fb26b747e5)), closes [#881](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/881)

## [0.49.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.48.1...v0.49.0) (2023-03-13)


### Features

* Add entity picture to entity config ([132547f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/132547f43901cd2fd17cf3755404a4ae4e3e83d0))

## [0.48.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.48.0...v0.48.1) (2023-01-30)


### Bug Fixes

* **api:** Allow data field to empty ([4e51506](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4e515062c944b976d871311a80ff384ecff30f24))
* **api:** Check for the type property ([e117475](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e11747542f749dc5226f77d46d5eb0e18509e3af))
* **api:** Don't render data when the source is from the message ([6a1c7df](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6a1c7df481a447abe1b741005c735e2b1d0eaede))
* Fix slow opening nodes and other issues with select2 ([ec97ddd](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ec97dddd0299e477078328f5c9070e77dbdd7621))
* **time:** Fix usage of toDate, luxon doesn't support it ([ca9a81a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ca9a81a0723d52e6ad7715746360ac40d9f38e6d))

## [0.48.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.47.2...v0.48.0) (2022-12-25)


### Features

* Enable message coalescing ([d235c35](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d235c3572ec5051cf11bc3bf26c9266f5ca9c659))

## [0.47.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.47.1...v0.47.2) (2022-12-21)


### Bug Fixes

* throttle registry lookups to 500 ms ([9fa2177](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9fa21773f2bce4ad25cbd3acdba3c1cd3d269235))

## [0.47.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.47.0...v0.47.1) (2022-12-08)


### Bug Fixes

* **server:** Catch exception when access token is invalid ([3d3cf8d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3d3cf8d5332da22ed810bb04190b250a9e921950)), closes [#770](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/770)
* **wait-until:** Fix typo in timed out status ([d46005c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d46005c1e9c93fce2bd5f9c724360dd7b7f40834)), closes [#755](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/755)

## [0.47.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.46.2...v0.47.0) (2022-11-13)


### Features

* Add water device class to entity config ([4e05721](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4e05721c8f184c90aa766d78a11eece0cc547b1b)), closes [#733](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/733)
* **entity-config:** Added Giga Joule as an energy unit ([#735](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/735)) ([4e8514c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4e8514c32409bb26005bb4f74fb6d33edb140874))


### Bug Fixes

* **entity-config:** Add missing moisture and wind speed device classes to entity config ([4e05721](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4e05721c8f184c90aa766d78a11eece0cc547b1b))
* Fix "show debug information" for all nodes ([65181f6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/65181f6cb8556456a2b904f50b23956a5c1216a3))
* **wait-until:** Catch errors thrown during timeout ([eab4c19](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/eab4c19400d572462f2fec2c8cd3645dc017709e))

## [0.46.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.46.1...v0.46.2) (2022-10-31)


### Bug Fixes

* **sensor:** Allow attriubtes input to be an array ([d066479](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d066479308310768019bc4c98bebb893ffac91ff)), closes [#725](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/725)

### [0.46.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.46.0...v0.46.1) (2022-10-19)


### Bug Fixes

* Changes so devcontainer works ([bddfde3](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bddfde313dfcf0add3de13c39d980816a17442fe))
* **sensor:** Expose sent data to output properties ([1dd6fb0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1dd6fb08071ff8d5fb0ef4517d1db4b5ec3864b1)), closes [#702](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/702)


### Documentation

* change url for device-config.md ([#697](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/697)) ([60a9bb9](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/60a9bb9d6862b58f7c73b8cf296ad18dc22092a7))
* Fix JSONata Example links ([#666](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/666)) ([46ee50f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/46ee50fd16de171247d8ca69dd44d696365d0269))
* Fix sidebar links for guides ([9422b63](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9422b637bb3a24857c8c26a881a265d243de0a89))
* More changes for contributing ([4711413](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/47114136dfd35da92d455e19f4bf18e6b4adc401))
* **trigger-state:** Remove reference to mustache template for entity id ([#699](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/699)) ([35e40fe](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/35e40fe36278bbb4adb03312b32756c6b027351e))
* **trigger-state:** Update config settings and input ([09250fe](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/09250fe91be8fa516302fd0ad8778fe030c8be11))
* Update contriubting and set up environment ([9422b63](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9422b637bb3a24857c8c26a881a265d243de0a89)), closes [#511](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/511)
* Update vuepress ([2a5b5f8](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2a5b5f81ca56024afd9776445aff8ba914a64c48))
* **update-config:** Fix links to other config nodes ([7ad62ee](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7ad62ee5ce19761ae4a7409b92dddaac27d052ea))

## [0.46.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.45.10...v0.46.0) (2022-10-09)


### ⚠ BREAKING CHANGES

* Dropping support for Node 12 and NR v1 and v2

### Bug Fixes

* Allow editor context to handle large number of entities ([0d496e2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0d496e26da51125511a98a8e9f2f4644ff37c62d)), closes [#696](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/696)


### chore

* Drop support for Node 12 and NR v1 and v2 ([5dbe2f5](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5dbe2f5a42c38ef365ab790b0ab8221edb0bf674))

### [0.45.10](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.45.9...v0.45.10) (2022-10-07)


### chore

* release 0.45.10 ([1fc5689](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1fc568942ca516bd3cf486f3f0c4c5be50d63ac6))

### [0.45.9](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.45.8...v0.45.9) (2022-10-03)


### Bug Fixes

* Remove entity from HA when entity config is deleted ([d78851b](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d78851b943bb22dc86ac70b4b86aff853bbf5265))

### [0.45.8](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.45.7...v0.45.8) (2022-10-03)


### Bug Fixes

* Send saved switch state on registration ([296bd37](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/296bd3718151b2e59be09838600519b03763deae)), closes [#685](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/685)

### [0.45.7](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.45.6...v0.45.7) (2022-10-02)


### Bug Fixes

* Use correct validation for sensor state input ([9a4522b](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9a4522ba8ea3fbed7152cc88c3c8a17770827aa1)), closes [#683](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/683)

### [0.45.6](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.45.5...v0.45.6) (2022-10-01)


### Bug Fixes

* **editor-context:** Update editor global on entity state change ([5bc0cdc](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5bc0cdc36c85ec3b434c24aaa922546353576c1a)), closes [#680](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/680)

### [0.45.5](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.45.4...v0.45.5) (2022-10-01)


### Bug Fixes

* **wait-until:** Allow validation to accept a number or an empty string ([87a8846](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/87a884646bac99d0f2fd9b22086a6b3bfbacac1c))

### [0.45.4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.45.3...v0.45.4) (2022-09-30)


### Bug Fixes

* Convert bool string to boolean when comparator is set to boolean ([e9dc0e3](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e9dc0e3f8218c8dc90dbe1baa7bd8e2b5c64cae1)), closes [#671](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/671)

### [0.45.3](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.45.2...v0.45.3) (2022-09-30)


### Bug Fixes

* Listen for the correct event states_loaded to publish entities ([ef48a68](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ef48a682268962ef237d7a2eb2a1b851c4332a1b)), closes [#672](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/672)
* Make sure old style node using comparator service has access to states ([f25bebe](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f25bebe10876ba6b87900f1414593a437a04d751))

### [0.45.2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.45.1...v0.45.2) (2022-09-29)


### Bug Fixes

* Remove validation for sensor attributes ([27a3ecb](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/27a3ecb2156a9611053eba3a5e4d1a8e67be30d8))

### [0.45.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.45.0...v0.45.1) (2022-09-29)


### Bug Fixes

* **sensor:** Fix attribute validation for sensor and binary sensor ([914b4b2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/914b4b2b46a5863d06abef6a5cf0dc9f0522eff1)), closes [#669](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/669)


### Documentation

* Fix spelling in node list ([cde607f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cde607f9e7438a48fd86238bd318476f8f10afac))

## [0.45.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.44.0...v0.45.0) (2022-09-26)


### ⚠ BREAKING CHANGES

* Entity node is being deprecated. Use the individual entity nodes.
* In the get-entities node "starts with" and "contains" will no longer return true for an empty string

### Features

* **config-server:** HA global context data can be enable/disabled ([053be16](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/053be1680877db3396cff5a4dc1050ce25f7b987))
* Create devices in HA that entities can be added to ([6c64212](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6c6421298acd176a9632d01ec34356417e163fda))
* **events:all:** Add event data comparison ([d8e3840](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d8e3840912312fd09df8bb3bab59864b6f2275c9))
* **update-config:** New node to update HA entity config dynamically ([7a70f43](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7a70f4396e250c3688e323cbcd79a51fabb4f0bf))


### Bug Fixes

* Add entity node back to group after importing ([73f8fcf](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/73f8fcf85f782d87d5816ed3b71de336ee5440d3))
* Catch all onEvent errors ([533c094](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/533c0940cdf6295f66dd44b4e31ecba6b5e4d4c6))
* **device:** Fix type for html option element ([58672e6](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/58672e6dc59dd2a037459ab7050c122d2da415d2))
* **device:** Use correct server id ([9cc4c75](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9cc4c75bb9680b7a7d2fdf94c6afc8f70c6cfed1))
* Integration event trigger ([3ec43c9](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3ec43c96b3e909cad692a3c29ed81f1602a3d525))
* Remove correct event listener when node is closed ([b1311b9](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b1311b923c8064dc1376082a9c38c4bdbb919505))
* Remove event listeners on node close ([21fbdeb](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/21fbdeb67437acdb84eea83724bdd895907b6724))
* **sensor:** Fix validation of state value and remove default output properties ([b03f1b4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b03f1b4649b26d9e3364dc1ef44672c0d28f87a5))
* Trigger Node Custom Output Comparators [#580](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/580) ([#665](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/665)) ([7e22233](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7e22233b01dfed5c35ed6008f4711754752ab4a7))
* **trigger-state:** Throw error when id is missing ([65b62fe](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/65b62fe4048436beb87d2a26fc726fb1d957dfbb))
* **websocket:** Stop device lookups call to HA when there's no connection ([f165659](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f165659ea654cd18586269d4604d3870d7e4e7d7))


### Style

* eslint changes ([9def058](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9def0588d3859327145a4d6a80ccb436552b0405))
* lower case status message ([c08f38d](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c08f38d2ad8b111fb33581d6638c7b09321f93b2))


### refactor

* Deprecate the entity node ([1e31ec3](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1e31ec37439729fc1081c7dcac978e01a11b77e7))
* Use new services in BaseNode controller ([51b9717](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/51b9717ec6607c1c11572cecd35dea6015e259b8))


### Documentation

* Add documentation for the new entity nodes ([36bb956](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/36bb956ed0e1daf963f3d44a67e69f2ac82970ad))
* Remove sidebar length ([7f65fec](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7f65fecc59e3e406fed96c94a011b15f81117470))
* restore entity node page ([2d4616a](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2d4616a102550f845d327df208dbcb99e4e9a095))
* spelling fixes ([0d20801](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0d208016085dfd7dd1405f1a04b6de6f386efe41))
* **update-config:** Fix spelling ([d70c836](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d70c836e4fdc60ce452f1bbce65228adfe841988))

## [0.44.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.43.1...v0.44.0) (2022-07-20)


### ⚠ BREAKING CHANGES

* **time:** The status text format of the node changed. Could breaking things if the status node was used to monitor the time node status text.

### Features

* Add configurable display option to the id selector ([c491806](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c4918065052c8f38b0ab81f62ddaf9c8901c7a42))
* Make datetime string in the status text configurable ([c6b2ecd](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c6b2ecd4ea6c7e87fb021ce6512e54fafe87851c))


### Bug Fixes

* **call-service:** Allow any input for the entity id field ([1d4f486](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1d4f486c03152e09b48b3822a4111c28d37b19c3)), closes [#615](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/615)
* **config-server:** Stop reporting base url error when node-red env var ([eb972b6](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/eb972b60c5a3814f702f68ce79bbf97db76838fb))
* **device:** Catch promise rejection from WS send ([28ff1d9](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/28ff1d9cc897bb74e8d10e0c1436d67306be96b0))
* **get-history:** Catch invalid relative time string ([32a0389](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/32a0389f14af2dfca95094dd05999d5bee8f8dbf))
* Make sure fractionalSecondDigits is a number ([43d7b8e](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/43d7b8ea0684fac1387dcc1ebb53576394e41d62))
* **render-template:** Add mode type to editor so it works with NR 3.0 ([6fb4de1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6fb4de1b30e42ec397df09ff01b962335ce23ceb)), closes [#647](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/647)
* Set status date migration month to short ([43d7b8e](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/43d7b8ea0684fac1387dcc1ebb53576394e41d62))
* **status:** Fix import paths ([d894b98](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d894b988eb7508ddcb25ed09c65853e7c99ecfc2))


### Style

* Remove unnecessary style from legacy label class ([685c2b1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/685c2b1ea05134025fa3ce24888a47fa9b339a1b))


### refactor

* **time:** Change time node to use formatDate ([e88abaf](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e88abaf5687b1aef968c65ee93e560aab6808442))


### Documentation

* Add button node link to node list ([a89f048](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a89f048e21abeec0f77752f37e2928c99abeb355))
* Change code copy plugin ([6272a91](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6272a91b985d279be0c494b2dc871f634cecd904))
* config changes for vuepress v2 ([0dd2f68](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0dd2f681586ffe130adac1d2785c9cbcd98f1f2c))
* **cookbook:** Fix JSONata example to use $number on entity state as it is a string ([ae751fc](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ae751fc8edb3f5329589755fefa41ba8d68ab767))
* Fix plugin config setting ([95f89f0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/95f89f03ad9aaed7ca3e96688adb92d46ce3bd66))
* Migrate docs to vuepress v2 ([cf890fa](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cf890fa5ce0bdf2615f50c80601a25039794ede0))
* **poll-state:** Fix output location information ([a4dcc28](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a4dcc280c6ee2f08e0925714bd92f27a9dc85531)), closes [#617](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/617)
* Update getting started prerequisites ([f002d04](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f002d04b1b592be4f9cf1bdcd9cac5788746bdf4))

### [0.43.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.43.0...v0.43.1) (2022-03-07)


### Bug Fixes

* **current-state:** Provide the message object so it can be used to look of msg properties ([62c4a39](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/62c4a391d7b5b273dad87717b11d32a505a2c0ed))

## [0.43.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.42.8...v0.43.0) (2022-02-24)


### Features

* Custom strings can be used in select2 selectors by using a # as the suffix ([e23ab9c](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e23ab9cfae9aeeb16fb33b3755cb71e177b389cf))

### [0.42.8](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.42.7...v0.42.8) (2022-02-20)


### Bug Fixes

* **call-service:** Don't add id to select2 if it is an empty string ([86e7551](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/86e75513fb8bdbd8c2a75364ac85d67bb064dced))


### Documentation

* **call-service:** Update tips and tricks and node docs with target info ([8073a88](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8073a88588e263714410b7134095910cc4e9cce3)), closes [#574](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/574)

### [0.42.7](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.42.6...v0.42.7) (2022-02-18)


### chore

* release 0.42.7 ([62203c6](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/62203c62a263f99080ea9fff201cdd828b93e3ba))

### [0.42.6](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.42.5...v0.42.6) (2022-02-18)


### Bug Fixes

* **call-service:** Check that select2 initialized before trying to read data ([07df6ca](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/07df6ca8fdb2f8407e3e543ac6fe96a0eae70c1c))

### [0.42.5](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.42.4...v0.42.5) (2022-02-17)


### Bug Fixes

* **call-service:** Send targets in the data field so HA doesn't automatically convert them to arrays ([d085ef4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d085ef444f04d3f472180eae6e4e6f895c7a22eb)), closes [#584](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/584) [#582](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/582)
* **entity:** Select correct attribute type value ([581992b](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/581992bc5465b1375e61e2bd85d7fc58fe76250e)), closes [#583](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/583)


### Documentation

* **cookbook:** Update actionable notification subflow ([b28415e](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b28415ebfe9eb2cb813054586250e9afb5020580))

### [0.42.4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.42.3...v0.42.4) (2022-02-13)


### Bug Fixes

* **call-service:** Allow "all" to used in entity field ([c3bd333](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c3bd3336575d3c95698ab7ebbccfc3629c185067))


### Documentation

* Add reference to minimum version of HA needed ([7a9865c](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7a9865c6f7e7331801a47229f312fd926b83e1e3))

### [0.42.3](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.42.2...v0.42.3) (2022-02-12)


### Bug Fixes

* **events-state:** Fix html issue for the if state row ([227faa3](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/227faa39d05e06c4d4cd9be0364e5b35d33929f3))
* **time:** Use correct check when no matches are found ([7590bf0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7590bf079b09127c47737d61c4193161c4179ee5)), closes [#576](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/576)

### [0.42.2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.42.1...v0.42.2) (2022-02-12)


### Bug Fixes

* **call-service:** Convert all targets to strings if only 1 id ([64b3467](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/64b346774f1f98c6de6c818b73849d2a065b4bd2))

### [0.42.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.42.0...v0.42.1) (2022-02-12)


### Bug Fixes

* **call-service:** If entity_id is a single id convert it to a string. Some services don't accept entity_id as an array ([25e1e86](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/25e1e866d9e5c34ac9f7df221c530cd36c05d5e3))

## [0.42.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.41.3...v0.42.0) (2022-02-11)


### ⚠ BREAKING CHANGES

* **wait-until:** Add entity selector
* substring filter type no longer parses comma delimited lists. Substrings with comma will be converted to arrays and the filter type changed to list
* Don't move resource files to the dist directory leave in the root folder so NR can find them
* **call-service:** The data field is no longer the last word for the entity id. The new target properties are. Home Assistant updates the data target properties from the target property.

### Features

* Add entity selector ([27880af](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/27880afa0253f51e499f3e671621b12fbb495dac))
* **button:** Move the button out of beta ([112d038](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/112d038035c9ec15381bca9fe6b7b97661f8a527))
* **call-service:** Add area and device selector ([8a33245](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8a3324562dcf8facf9185b57cde2a3f7033b5ba6))
* **call-service:** Filter entities based on service target ([57f59fa](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/57f59fafe21e677d891f01a107f64ff125862122))
* **events-state:** Add entity selector ([61b8ad1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/61b8ad1f538a4c0593da00881e48e7746353e718))
* **trigger-state:** Add entity selector ([c8dfbc2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c8dfbc270d83976b400913aafe2c9b2ebacab3ba))
* **wait-until:** Add entity selector ([27880af](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/27880afa0253f51e499f3e671621b12fbb495dac))


### Bug Fixes

* Add config node id to HA editor setup ([47f18d1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/47f18d16a5ecb46161f1d6c878f5816c5040ff88))
* Add node path to debug output ([721e061](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/721e0611a6b1b22ef9361284fed92212d705493d))
* Allow ${envVar} in select2 inputs ([a638cd0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a638cd0912d17015f15135f81c5b0542766d39cf))
* **call-service:** Convert comma delimited entity id list to array ([87e8209](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/87e8209a72e78aee6e942255f726c244e4ff2b37))
* **call-service:** Fix migration of entity id to target ([29c260b](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/29c260b9148d063e6dd20924a9ab20c32d94f9fc))
* **call-service:** Fix parsing of data field ([8bf60f9](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8bf60f9ecd5b322f0c5972c53b507e0594881203))
* **device:** Add missing boolean type for the device capabilities ([2d0e37f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2d0e37f573f6b6a70c53aab6fd694a9489021813))
* **device:** Add missing integer type for the device capabilities ([2d0e37f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2d0e37f573f6b6a70c53aab6fd694a9489021813)), closes [#565](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/565)
* Don't move resource files to the dist directory leave in the root folder so NR can find them ([55dd39b](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/55dd39b737417f8b6b5a04d11aa248fb347616a6))
* **entity:** Only output state change when the state actually changes ([d6c6cf4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d6c6cf472ce99834c2d255e407c139342a065ae6)), closes [#562](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/562)
* Fix circular dependencies ([b400bf3](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b400bf38bd70e82765f68d20d2a0887cf3bef077))
* Fix filename case for hassAutocomplete ([b9fd34c](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b9fd34cde5aaa834088f46962d326dfbcb57e39e))
* **migrations:** Delete properties with undefined values from the config ([d1ad8ae](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d1ad8aeeffab7c40ffde18bdd5ee37a6f3390e36))
* Stop css from polluting the global css scope ([227e940](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/227e94042f0eda501a0ce904750fe718466d492a)), closes [#552](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/552)
* **trigger-state:** Call haServer.init before entitySelector so it know which server to use ([b8487a4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b8487a428581e9f0eedb3860ed50c207bcbafc53))
* Update the HA service list on each update just not the first ([22f8c0a](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/22f8c0a0fa7183c4eea4eb4141263e11bb2b0657))


### Documentation

* **current-state:** Remove old node options and add For text ([ff40f75](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ff40f757b416f9086e3df41e73f07f7856cd7826)), closes [#561](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/561)

### [0.41.3](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.41.2...v0.41.3) (2022-01-03)


### Bug Fixes

* **button:** Fix removal of event listeners ([a52acdb](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a52acdbe46cd3a6c0cf34a990ecad44605fceb1e))
* **config-service:** Fix removal of event listeners ([7aabccb](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7aabccb2d3ffecf81b8df9e03029fb86a9aa10d2))
* **entity-config:** Fix removal of event listeners ([79bdcb9](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/79bdcb953befc90d2c7615c7b6cbdbb8c4b83088))

### [0.41.2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.41.1...v0.41.2) (2022-01-01)


### chore

* force release ([e2be391](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e2be3910c12782bf05420fb7bab5573598f9a8c1))

### [0.41.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.41.0...v0.41.1) (2022-01-01)


### Bug Fixes

* **button:** Ignore unknown subscription ([4faad95](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4faad95db7ac23041ba15ae28cdc1c94cc4221b5))

## [0.41.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.40.0...v0.41.0) (2022-01-01)


### Features

* **button:** Add button entity ([1f2fca0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1f2fca057d1dce1390b039ef304d7fa1d421f7ae))


### Bug Fixes

* lint fixes ([77e97e0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/77e97e0152eac87fb20b484c0567c3cc2be35255))


### Documentation

* Fix typo ([#538](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/538)) ([afac5f8](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/afac5f8115938d1ca7c942de1888ba77e2edd61d))

## [0.40.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.39.0...v0.40.0) (2021-12-19)


### Features

* **entity:** Add state_class and last_reset to the sensor entity node ([156f4ad](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/156f4ad24a3fd506bfa9b028dbd0fecbc19f4567))


### Documentation

* Fix github branch reference ([335ad8a](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/335ad8aa96f9ce6a7cb1955c3848be5e77dd60b0))

## [0.39.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.38.2...v0.39.0) (2021-12-10)


### Features

* **current-state:** Add check to see how long entity has been in current state ([eac0c4a](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/eac0c4a51dd13292d7938850a71438eb5d15b70a))

### [0.38.2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.38.1...v0.38.2) (2021-12-09)


### Bug Fixes

* Change the status date string to use h23. Fixes the quirk with en-US showing 24:xx instead of 00:xx. ([8efe502](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8efe50234b29f12a2c1f2e05b4acc42459cd2de5)), closes [#524](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/524)
* **events-state:** Check if state property exists before accessing it ([1e38d7f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1e38d7f3a44b50de11fab44b985c2741eb5d4a6b)), closes [#525](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/525)


### Documentation

* **cookbook:** Update Holiday Lights example ([73b1bf5](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/73b1bf5a13bf34a94e574ed4c5e554007f67cafa))
* **get-entities:** Move get-entities cookbook examples to the node page ([a9390c2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a9390c242a002fb408ae35dc271107faaa8d396f))
* **get-entities:** Remove link from cookbook and fix example links ([faec40f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/faec40f1567e3a6cd7f160238f9abcf36cedfd23))

### [0.38.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.38.0...v0.38.1) (2021-12-06)


### Bug Fixes

* **entity:** Catch errors while registering entity ([5d13aed](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5d13aed08719a1e1258204138ed332effae5fac8))


### Documentation

* Fix typo ([#508](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/508)) ([8278d14](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8278d1422e7396e01c32feb617d4291813d6c6b9))

## [0.38.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.37.0...v0.38.0) (2021-11-06)


### Features

* **poll-state:** Enable dynamic interval  length ([f6904c4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f6904c4e1a2d3eaaeaf04de8a6efb2399c131b1f))


### Bug Fixes

* **entity:** Only save payload to disk if resend is enabled ([f847e11](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f847e113b154495b20143a5c4964cd97020a4289))
* **get-entities:** Check if property exists before seeing if it starts with something ([8a5be79](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8a5be79ed2a672e57168a9d10a4bbf2c8583c213)), closes [#453](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/453)


### Documentation

* Add another example flow in the cookbook ([#504](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/504)) ([76c5987](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/76c5987a3710c40efc85722b2992bf4909d70c43))
* Fix cookbook entry HA restart ([3696c44](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3696c44c9160deae4edb2f51b8d484f0267ebc7c)), closes [#505](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/505)

## [0.37.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.36.1...v0.37.0) (2021-10-27)


### Features

* Add heartbeat tracker to websocket connection ([090e8bf](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/090e8bfb2336cbb6ab7c8f3611bb5d7ad47c567d)), closes [#488](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/488)


### Bug Fixes

* Fix linting errors ([3bb743d](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3bb743de49c76517e9dd51a422804d1a5031f6cb))

### [0.36.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.36.0...v0.36.1) (2021-10-22)


### Bug Fixes

* Close old connection when config changes ([180e916](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/180e9167477b119a175ea4e9ca61436ff59fec18))
* Use correct hostname in logs ([180e916](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/180e9167477b119a175ea4e9ca61436ff59fec18)), closes [#447](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/447) [#430](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/430)


### Documentation

* Recommend removing Events: all node. ([#490](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/490)) ([5cf7af0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5cf7af0491f41bb15862505a1eda39b8d447eaa6))

## [0.36.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.35.0...v0.36.0) (2021-10-18)


### Features

* **device:** Add select type for capabilities ([ea3339a](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ea3339ab11a2a9a92b04b0bb783233fe27707c5b))


### Bug Fixes

* **device:** Send capabilities along with other action values ([ef8e1ae](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ef8e1aed7abda37ed3747931785e9952963839a1))

## [0.35.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.34.0...v0.35.0) (2021-10-13)


### Features

* **tag:** Add ability to listen for all tags ([eac5921](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/eac5921e070c2e26ef950837fffd6c7ddbdb96fa))
* **tag:** Add output properties ([421b77c](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/421b77ca62f0ea4302c2890c2b54a833b48e4e32))
* **tag:** Remove beta status from tag node ([f5f8a82](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f5f8a828d7f20fd5c097f165096737030291361c))
* **time:** Add custom outputs ([5d60ad6](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5d60ad6d5df4877ed01260a7880dfc4a38eb6641))
* **time:** Add the ability to select which days of week to trigger on ([73ed3b0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/73ed3b05222f4c3487a4666d6cbb175ab63d9cd4))


### Bug Fixes

* **call-service:** Check for example before trying to load it ([bd54acf](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bd54acfcd645c497663c968f5d28ba66c39f1b78))


### Documentation

* **call-service:** Wording change ([5feff91](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5feff91106bc8c87b4b08a24d7f43fcdd5737469))
* **README:** Change build branch to main ([645317c](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/645317c688840bc15dc9c543d8a0fbe92437e74e))
* **Scrubber:** Remove console logs ([8adf96e](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8adf96ecaae17670c9ba2bb1958b0b372108f5fa))

## [0.34.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.33.1...v0.34.0) (2021-09-30)


### Features

* **device:** Add area name to device selector ([c7c6f26](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c7c6f263cb6f3748eaf25b259d5fbb2858ea630c))


### Bug Fixes

* **device:** Only load the latest device data ([f88d21f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f88d21f3d5e4d363de474b6526a8ed59b9d2dfc4))
* Fix typo in beta warning ([1d7ca53](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1d7ca535f518e6ab23c0b4cfbe3ec2461a878a37))
* **tag:** Display id if name doesn't exist ([bcab997](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bcab99732a66a62c8fcdba1458d3abfa1754fac3))


### Documentation

* Add docs-only and info-panel-only components ([5383e97](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5383e974c9cce930aa5adc01006777b0a3ad695b))
* **cookbook:** Update using date and time to show examples for the time node ([a07ad4d](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a07ad4dbb58332c2b9c6e35382a65b6295b014b5))

### [0.33.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.33.0...v0.33.1) (2021-05-30)


### Bug Fixes

* On integration event only enable node if it's not the trigger-state node ([0f2f18a](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0f2f18a50dd84d18d4c40ba3a020b7666606f14e)), closes [#417](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/417)
* Only fire integration not loaded event when then integration is not loaded ([5cdc4ca](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5cdc4cab219639e9641b12ee0740cb50e0ae8421)), closes [#404](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/404)

## [0.33.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.32.1...v0.33.0) (2021-05-26)


### Features

* **get-history:** Add friendly names to autocomplete for entity id ([e14d84f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e14d84f8a69833f9abf0ed685ff44338cceae7cb))


### Bug Fixes

* **get-histry:** Use correct field id ([e14d84f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e14d84f8a69833f9abf0ed685ff44338cceae7cb))

### [0.32.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.32.0...v0.32.1) (2021-05-26)


### Bug Fixes

* Make all autocomplete comparisons non-case sensitive ([da591ac](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/da591aca21e065315f56e69d60f2c399f7a44d03))

## [0.32.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.31.6...v0.32.0) (2021-05-26)


### Features

* Add friendly names to autocomplete for entities ([#408](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/408)) ([77d2e5e](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/77d2e5e73fb99440b664447221425c93ef636c3f))

### [0.31.6](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.31.5...v0.31.6) (2021-05-25)


### Bug Fixes

* Handle promise rejection when user doesn't have tags component enabled in HA ([12f37dd](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/12f37ddbe5a77cffcf97d044d59cf2a3a4b44c1b))

### [0.31.5](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.31.4...v0.31.5) (2021-05-23)


### Bug Fixes

* **event-state:** Add missing data for JSONata outputs ([d4d4307](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d4d4307285827a5c26dcd9e8780417550f15a668))

### [0.31.4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.31.3...v0.31.4) (2021-05-23)


### Bug Fixes

* **events-state:** Add output properties backend code ([a25c565](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a25c5658b01dfcdfa777fadff89ea6e9b2b13a3a)), closes [#398](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/398)

### [0.31.3](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.31.2...v0.31.3) (2021-05-21)


### Bug Fixes

* **ui-device:** Make sortDevices more robust ([46f8973](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/46f897351fae47e878b01dc73f58050e8a924465)), closes [#396](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/396)

### [0.31.2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.31.1...v0.31.2) (2021-05-20)


### Bug Fixes

* **config-server:** Fix loading of  Unauthorized SSL Certificates ([517cf39](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/517cf394687d1b28d54062eaa23c58076efa6bef))
* fix migrations for config-server not loading correct values when schema was false ([517cf39](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/517cf394687d1b28d54062eaa23c58076efa6bef))

### [0.31.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.31.0...v0.31.1) (2021-05-19)


### Bug Fixes

* Fix status search and replace error ([c228278](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c228278af6e2d944b150cd6c18893fe937c678db))

## [0.31.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.30.1...v0.31.0) (2021-05-19)


### Features

* Add $randomNumber and $sampleSize as JSONata helper functions ([b5b65bf](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b5b65bf13c4b0c47a1821e23f7f504133c75c13c))
* Add device node ([b08fcbe](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b08fcbe4031f0a12b785b63b114a28bd79915409))
* **api:** Add custom outputs ([da0187f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/da0187fb796d5fc8c8ffaa4dedbcedfd2f3e6fc0))
* **call-service:** Add message queue ([58df3a0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/58df3a056d87fd7b666650e9902908ce0a116742))
* **current-state:** Add custom ouputs ([f4ecbb8](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f4ecbb8fd88c76ca277cc2e08dc15e914ce276ec))
* **events-all:** Add custom outputs ([0a3fc23](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0a3fc236e07307511ed2ff9ca0eda17725135b67))
* **events-state:** Add custom outputs ([aa07fb4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/aa07fb4cbbcb07cc547655c19bbbab59929ab0e9))
* Make use of NR v1.0 async send and done ([d5b69f4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d5b69f4a52c87cc610e45f33740e625acdac62db))
* **migrations:** Add config nodes to mass update ([5d23126](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5d231264e8c2330b4d45577a1a6b274388ab2e3d))
* **tag:** Add tag node ([17585bb](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/17585bbcdd32b247aac774d773cb46b84e4bb650))
* **time:** Move time node to beta release ([27caacc](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/27caacc3ceacfe3d400a4c528ecaedbb20f45d1e))
* **webhook:** Add custom outputs ([5dff14b](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5dff14bb98a2ec376b968a584550602334df277a))


### Bug Fixes

* **api:** add try catch for setCustomOutputs ([ee5189d](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ee5189dbc28198e0f4474750e0a9bf36265026b4))
* Check for valid property for custom outputs ([f971856](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f9718564605143674d0918c82ffc224d1d5b29aa))
* Check for valid server before processing input ([a86a9a6](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a86a9a67ae734c3d82af069c9953706015ed22a8))
* check for valid server config before using it ([d7b322b](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d7b322b8bc970f3504958f85514ab6995960d5c6))
* **ci:** Don't lint included external libs ([8cd6735](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8cd6735de37c43efbca7f512aadf3e3401fb3589))
* destroy bonjour after finished using it ([eb2208f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/eb2208fc2cb1a840c4aeeb29927c7962ab6c5f12))
* **entity-switch:** Remove unused declaration ([e6b15a0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e6b15a0335c7a236c6c3ab6c609ad65bae787e8c))
* Fix Comms import ([8c51877](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8c5187732bd2b80178767eb0f3c26d9d7b9311f1))
* **migration:** Move event-state for properties to a newer version ([de68154](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/de68154200e807a04c8eb51cafa66f8c12e0efec))
* **migrations:** make sure schema version is a number ([e1bc0f8](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e1bc0f80c64c43b77a5ab479d3804a87e30ffadc))
* **migrations:** swap conditional for default value ([996b9ef](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/996b9ef2f91a9217dc7e9019ce2ea0f5fe1e7b97))
* only trim spaces of server url if it exists ([f9ce69f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f9ce69fd3efbc841c9593d4ada852ce3a067a09f))
* **poll-state:** call correct error method ([5f7b1a8](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5f7b1a8501e56068571da6a5d24dde5315819c8d))
* **poll-state:** Use correct element id for entity_id input ([0c2fe30](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0c2fe305afcac9e86d8e7a7e32281173c2a1930a))
* request autocomplete results only if server actually changes ([27dc32a](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/27dc32a5513e4719b4145081908a9970736d57d7))
* **routes:** fix server id for getting integration version ([fc6c808](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fc6c808921fc0f7b0d2a6f206d76b570d58ace88))
* **routes:** flatten out properties array ([45df3f1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/45df3f1cd09d2da72d3426fb3134003aad1434a5))
* **status:** check for valid homeAssistant before adding listeners ([c1d29ec](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c1d29ec4d50e659e7cd08fc01692d914ae619191))
* **time:** Check jsonata length before attempting to find entity ids ([e3de59e](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e3de59e804e39bed42539ea46a07a1e873287a5d))
* **time:** use correct i18n errror message ([be3db24](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/be3db24e535d01be3f740ee7b9c97ad17bcba602))
* Use correct element id for update all button ([6bcf9a8](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6bcf9a8dade2c92fe89199e04cbf1edf08191538))
* use the correct RED ([03bb7a0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/03bb7a0cb44d920ffcf199528aa1b3d67687f776))


### Documentation

* Add github discussions link to header ([dfa74a7](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/dfa74a795d5dc622eb83959e424b0fbc349d8533))
* Add new nodes to index ([7b305d0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7b305d0f8ca6ca7400392eeadf8919897fba263a))
* Add new nodes to TOC ([9a73e86](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9a73e865aee26acb754e869d12c423cea941281f))
* **cookbook:** Correct spelling ([28928b4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/28928b4c8a6571c247b043781db0691000c535ed))
* **cookbook:** Update starting flow after HA reboot ([388b70a](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/388b70a148f8b1af0413347a6f13c5a1278512b5))
* **current-state:** add information about custom outputs ([e9fcb91](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e9fcb9113eb853eb6f29383eea3c05da70bcd6dc))
* **events-state:** Add custom output information ([e2a11a9](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e2a11a9e27b78b67a1c4f14bb272664599f184a2))

### [0.30.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.30.0...v0.30.1) (2021-01-10)


### Bug Fixes

* **entity:** update getValue name change ([0531b86](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0531b86f1f5fdef68dd96bcb203c42b3b4e406d6))

## [0.30.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.29.1...v0.30.0) (2021-01-10)


### Features

* **call-service:** Add load example data button ([2ef840b](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2ef840b4a0de49ff0df2bd2293cb2eadd9090faf))
* **entity:** Add ability to have the switch entity output on state change ([703568e](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/703568e16094f2817ed53d0e4ecd592eae3dd331)), closes [#228](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/228)


### Documentation

* **cookbook:** Update vacation example ([f6080ca](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f6080ca3ad9cfed55bb3f8006ad972504de95a8a))
* **guide:** Add call-service tips and tricks ([499ad96](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/499ad96068714bbab8511266e67c6750a1c73c83))
* Update holiday lights export to include autogeneration of HA helpers ([ddb5741](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ddb57416b95f855c7853c99a68bb998bfc34bacb))
* Update README.md ([#325](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/325)) ([9fe6023](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9fe6023e4babd2f7d5761b3df3178604f62f28c8))

### [0.29.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.29.0...v0.29.1) (2021-01-02)


### Bug Fixes

* **call-service:** input_datetime entity list needs to be an array for multiple entities ([ae53a73](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ae53a73a71532e54d68d8cba05903fb802a10c76)), closes [#323](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/323)
* **call-service:** input_number requires entity list to be an array for multiple entities ([cf64bed](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cf64bedb2cffe2f80887bb8e60d2e43b2b639109))

## [0.29.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.28.0...v0.29.0) (2021-01-02)


### Features

* **scrubber:** Add the ability to replace all references of HA  server id with custom one ([4eb4323](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4eb43237cf74255acaa9fe609971930f62d4b171))


### Bug Fixes

* **api:** revert unintended changes ([fb44429](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/fb4442959b7a0d481b0875a1ad7c7e9b55ff14cf))


### Documentation

* Add code copy ([8eb03c8](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8eb03c88090ec2eed438bd13037639ffe404d423))
* Fix link for use case [#2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2) JSON code ([#320](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/320)) ([4f168ca](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4f168ca2d9f4deaf8babe576a2498c1d90b6ab2d))

## [0.28.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.27.9...v0.28.0) (2020-12-31)


### Features

* **time:** Add time node ([74d4415](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/74d4415671dd5645188a8a5e5c68b2514d4e11d5))


### Bug Fixes

* **entity:** check for current connectin before attempting to access it ([53cdb93](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/53cdb93f59b95c8d0978a81544480ff3f529fd72))
* validate base URL before passing it to websocket constructor ([94d603d](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/94d603d3d6fae45bb3b5ce13811c030be63dc941)), closes [#316](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/316)


### Documentation

* Fix TOC for render-template and time ([f4e4ce6](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f4e4ce6ef396ec296c349051e82f36d40b3660c3))
* **cookbook:** Add use case [#2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2) to actionable notifications ([e1d4cab](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e1d4cabbc0c6697f2f6fe80726b294c77fc2e27e))
* Add actionalble notification subflow to cookbook ([51ad8f2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/51ad8f2881af35e96473d87e2f18464b9c957554))
* Add discussions links ([61c31bd](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/61c31bd24913c3db3be1b4797f93b59d837cbe12))
* Add link to the discussion section for holiday lights ([c9c97b0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c9c97b0cfabcec937536db46c3d37253e3666d3e))
* fix actionable notifications use case 01 to use trigger nodes ([ee37b9e](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ee37b9e750a9d4677a8a2578a20be8ef7a3b5db1))
* Fix Daily alarm using Datetime Entity Example to account for leading zeros ([c3cde97](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c3cde978f6ffb1e0b2673567f07966dfe99b0954))
* Update holiday lights example ([4aae90c](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4aae90c431e330f21a6ae4972ff21ccfd698c61a))

### [0.27.9](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.27.8...v0.27.9) (2020-12-11)


### Bug Fixes

* check for valid value in list types of conditionals ([7fd9545](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7fd95459d70f62577b38c4ae0360880b6b7e1dc8)), closes [#301](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/301)
* **events-state:** cast state before setting new/old state ([f49fd82](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f49fd823952fe1c51b21c96fab919845b6dc3efe)), closes [#299](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/299)


### Documentation

* Add holiday light scheduler example ([5822c41](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5822c411b93ba900988fae70248f6561aeb6db58))
* Update holiday light scheduler for WLED v0.11 ([0a6054c](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0a6054c329abb3cd8952b9b4b0b5ab57169ea660))
* Update holiday lights example ([70aff6e](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/70aff6ea4804b956c0af608a92ebd5071829bfde))

### [0.27.8](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.27.7...v0.27.8) (2020-12-05)


### Bug Fixes

* ignore state_changed events that doesn't have a new_state ([85217fd](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/85217fd538286cdbfbab7a344ec0f6eea8e6738d)), closes [#297](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/297)

### [0.27.7](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.27.6...v0.27.7) (2020-12-03)


### Bug Fixes

* fix exposedNode has already been declared error ([aeceffa](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/aeceffaae9967543abcd7fccd29fcd253f2a96c5))

### [0.27.6](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.27.5...v0.27.6) (2020-12-01)


### Bug Fixes

* **event-state:** check if old state is valid before attempting to access state ([a16e964](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a16e964c454a00367f4c8e300660bc5df01c7273))
* fix eslint and prettier changes ([8497b1a](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8497b1a0e98a02580baef5aa4cf6bc00d2806614))


### Documentation

* **cookbook:** Add starting a flow after HA restart example ([b82affd](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b82affda5aca33aca2d4de753694ba934d855043))
* Add zone to node index page ([0b5407a](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0b5407a3c0a6fec52c8a3c2d10b6063233bfe7b3))

### [0.27.5](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.27.4...v0.27.5) (2020-11-19)


### Bug Fixes

* **current-state:** Check the conditional before modify the message ([8154bbd](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8154bbd765469453b6b540d572dec82ccac25fd8)), closes [#287](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/287)


### Documentation

* Correct REST and Websocket API links ([#280](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/280)) ([cf9d858](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cf9d858ed0e4fd8ecb895d579e4c7b0fdf82a100))
* Fix cookbook link ([53cc484](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/53cc48457598f318f31eb80cc0873eeafe6e84f5))

### [0.27.4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.27.3...v0.27.4) (2020-10-11)


### Bug Fixes

* **events-state:** fix logic when checking for valid event ([b6118a5](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b6118a5ca91dcdcf310e95af22627b6c24ef87f6))

### [0.27.3](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.27.2...v0.27.3) (2020-10-11)


### Bug Fixes

* **events-state:** reset timer active flag when condition is false ([d119307](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d119307618e27d3d7044601a3614d678bf51b88b))

### [0.27.2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.27.1...v0.27.2) (2020-10-11)


### Bug Fixes

* **events-state:** Don't reset for timer if state changes but condition is still true ([2735eb2](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2735eb2d3766726b6f68e765f6e4425e60098a09)), closes [#277](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/277)


### Documentation

* **events-state:** Change some wording ([711f334](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/711f334b00879125b24808311c3fe22ac5724b52))

### [0.27.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.27.0...v0.27.1) (2020-10-06)


### Bug Fixes

* **event-state:** Pass the correct level of the event to msg.data ([4676c08](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4676c08c808bca1aebff0049fa7577dbcafca9bc))
* **event-state:** Use the correct clear for setTimeout ([db39c3d](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/db39c3df95bca1dcbc12cec103899f40c552e2b0))

## [0.27.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.26.1...v0.27.0) (2020-10-06)


### Features

* **event-state:** Add predefined ignore event types ([d70ba6f](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d70ba6f539e019db8b7ccee418347277eec6844e))
* **events-state:** Add for condition ([61021a8](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/61021a80aad0d47af7e51b9694e2e7630e0ee2f6))
* **zone:** Add enter or leave event type ([735437b](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/735437bac400c94ec404ee1083a7266dba3978ed))


### Bug Fixes

* **event-state:** Add default for unit ([1d66aca](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1d66aca75de249717419494c909074f779bfa749))
* revert change to ignore state_changed with prev state was null ([4503856](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4503856fb64975721e2cf40c6202ebc1a4f632e8)), closes [#271](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/271)

### [0.26.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.26.0...v0.26.1) (2020-09-27)


### Bug Fixes

* **trigger-state:** fix autocomplete for entity id field ([6ce5d0d](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6ce5d0dc0b998659aeb13bece30c1cf4ffa80400))

## [0.26.0](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.25.1...v0.26.0) (2020-09-27)


### Features

* **trigger-state:** conditions and custom outputs editable ([358c909](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/358c909363d801698e7a8cd2c83c416c84485beb)), closes [#221](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/221)
* **zone:** add ability to expose to HA ([a35a571](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a35a5719977441e387fda6ef5149015646223410))
* Add zone node ([3ac9cf4](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3ac9cf4c498057547d6c06f12f511b7d3e775680))


### Bug Fixes

* **zone:** update autocomplete source after new data received ([a6d6c29](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a6d6c2968ab435a9c808679292952053cc01bd1e))
* fix conditional for null old_state ([ac9158e](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ac9158e8241b934d91371199c8c81241cf11cf09))
* ignore state_changed event if old_state is null ([6f0a8b5](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6f0a8b5d1f40b68f37b3ff1ea7651949c137049e)), closes [#266](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/266)

### [0.25.1](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.25.0...v0.25.1) (2020-09-12)


### Bug Fixes

* check isHomeAssistantRunning for output on connect ([64d1b45](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/64d1b45127819df31e5ffef314ef6a0f7125b8f5)), closes [#262](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/262)
* stop enabling trigger-state node on connection to HA ([cba1aad](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cba1aadbbe3474a001e4787cf85fabde91ebd3ec)), closes [#261](https://www.github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/261)

## [0.25.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.24.1...v0.25.0) (2020-08-29)

### Bug Fixes

- **events-state:** Waiit until HA is running before outputting ([3e62ab7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3e62ab7c6c042149b9153657cae92523a35f2002)), closes [#248](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/248)

### Documentation

- Add another example to using datetime entities to trigger flows ([e6ca74e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e6ca74ea3050ed894d191c8e410af31ea9da887a))
- Add Using date and time entities to trigger flows ([2b5f228](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2b5f2284f336ce5634412896f78a83a36a3b7f50))

### [0.24.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.24.0...v0.24.1) (2020-08-08)

### Bug Fixes

- **wait-until:** Use the rendered template on event check ([5721ebb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5721ebbe4182f4c12839282252e3065ad6c362f4)), closes [#259](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/259)

## [0.24.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.23.0...v0.24.0) (2020-08-04)

### Features

- **events-all:** Add option to output events before HA state = running ([3f2e6ec](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3f2e6ec6c858a9e1148f8df1b37ae05ee651a25f))

## [0.23.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.22.6...v0.23.0) (2020-08-02)

### Features

- Add extra data to the events:all output ([4212cac](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4212cac8e86ca6ddfe9a30d90b46b5e2828367a2)), closes [#229](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/229)

### Bug Fixes

- Handle resubscribing after a disconnect ([93d396c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/93d396cc4eca828b3d512db3f35e5586023311cc)), closes [#250](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/250)
- **trigger-state:** Only update HA when integration is loaded ([1c187a5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1c187a5f78cc658550248ac4a832c90be73a904f)), closes [#256](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/256)
- wait until NR integration is loaded ([42b02cb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/42b02cb1c9139f365442bbbaa761aa7a0149d26c))

### Documentation

- add documentation for events: all changes ([6078302](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6078302a08c93b60e3791e5ceac317f93c116101))

## [0.22.6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.22.5...v0.22.6) (2020-06-25)

### Bug Fixes

- Wait until HA is in running state to emit events ([92cdb64](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/92cdb64335f88387acf046463fa1ae7448cbf33e)), closes [#246](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/246)
- Wait until integration is loaded before attempting to register entities ([1d8eb04](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1d8eb04c71e2b51bbe78590595aa69e22977d2c9)), closes [#247](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/247)

## [0.22.5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.22.4...v0.22.5) (2020-06-03)

## [0.22.4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.22.3...v0.22.4) (2020-06-03)

## [0.22.3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.22.2...v0.22.3) (2020-04-25)

### Bug Fixes

- **poll-state:** stop init() from overriding super.init() and being called twice ([0162db6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0162db632059dbc88857efeafcc245f79948c21e)), closes [#236](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/236)
- **trigger-state:** enable/disable inputs correctly update state of switch in HA ([b86e32a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b86e32a9355fa6a5f416ad3bfd324b832af05329)), closes [#233](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/233)

## [0.22.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.22.1...v0.22.2) (2020-04-03)

### Bug Fixes

- "NaN" for events-state-changed ([5aa5b71](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5aa5b71e945ba6e3fd16063511d47e2fcbc31b7e))
- final final fix for NaN bug ([10325fa](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/10325fa7cfd6bc1dc0c7115a989c5a3d2a271d3e))
- Final fix for NaN ??? ([b363e27](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b363e27659d8b0482b2de9f18899d4420d8cecef))
- null state for event and states data ([9dc1a7b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9dc1a7b01258a4aada1fb48614774329429f5cc2))

## [0.22.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.22.0...v0.22.1) (2020-03-30)

### Bug Fixes

- Revert HA websocket lib update ([d07ff35](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d07ff356511f55c16383ffd376a5a118d64c967b)), closes [#225](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/225)

# [0.22.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.21.5...v0.22.0) (2020-03-30)

### Bug Fixes

- Process msg property even when set to false ([7028eae](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7028eaeb9e825ba9a492c5f61abe394f8cd929c9)), closes [#219](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/219)
- **trigger-state:** Restore default value for state_type ([4a26221](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4a26221a1a2a2fcf3081e83fb110961013852835))
- Wait for persistent data to be loaded before registering with HA ([2f76691](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2f7669144b10bf9940c11be3400e37590941dd30)), closes [#223](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/223)

### Features

- Improve colors to work better in dark themes ([d153070](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d153070ca3bd00b303eeab2ee97ebb1a2dc524bf))

## [0.21.5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.21.4...v0.21.5) (2020-03-09)

### Bug Fixes

- Use correct entity type when removing node from integration ([f842578](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f842578ead04f61d76bf57c0bb046e51dfde3f90)), closes [#217](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/217)

## [0.21.4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.21.3...v0.21.4) (2020-03-06)

## [0.21.3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.21.2...v0.21.3) (2020-02-28)

### Bug Fixes

- **trigger-state:** Use correct entity id when checking against event entity_id ([c3e7729](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c3e7729245c946aa0c4d8f12f88e098d9e63939c))

## [0.21.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.21.1...v0.21.2) (2020-02-28)

### Bug Fixes

- **wait-until:** use correct entity id for check against current state ([f2d47c5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/f2d47c5b6392731efb2ff01666252c80d153ae08)), closes [#210](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/210)

## [0.21.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.21.0...v0.21.1) (2020-02-26)

### Bug Fixes

- fix breaking change caused by rebranding hassio ([c6dcaac](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c6dcaac10c601557295c35b335dd19b3cb3086ad))

# [0.21.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.20.2...v0.21.0) (2020-02-26)

### Bug Fixes

- Prior to 0.90.0 is_admin doesn't exist check for it to exist and not true ([3f07f55](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3f07f55cbb257347e95e9033bf1dbd46936c2036)), closes [#207](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/207)

### Features

- **entity:** Rename sensor node to entity and add new entity type switch ([059c340](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/059c3403a4f90eefa7d5921d93c4e765f0c0601a))
- **wait-until:** Entity Id can be a exact match, substring or Regex match ([9738bb5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9738bb530d74df84f3cf69fd1f8e6e1df6094e4c))
- **wait-until:** Timeout property can be a JSONata expression to allow for dynamic timeout values ([9dcbe1a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9dcbe1a1ba6e803b578cb74206f6835a9a6965b6)), closes [#206](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/206)

## [0.20.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.20.1...v0.20.2) (2020-02-14)

### Bug Fixes

- HA rebranding fixes/changes ([b0df6d5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b0df6d50407d856d49c10e08b5f59f83162abf87))

## [0.20.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.20.0...v0.20.1) (2020-02-12)

### Bug Fixes

- Fix status message for non triggered events ([5d7faa4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5d7faa440a35c72f2f8d198e9ea823a89b0d982c))

# [0.20.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.19.5...v0.20.0) (2020-02-12)

### Features

- Add ability to handle nodered.trigger service call ([aba9eab](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/aba9eabc37dad38e3054aae5abe1bbaf6492c23b))
- **integration:** Handle nodered:loaded event from when HA loads custom component ([072cec7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/072cec7f5dd1c991f8da65f28aec67365f4aa407))

## [0.19.5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.19.4...v0.19.5) (2020-01-24)

### Bug Fixes

- **get-history:** Set end date when using relative time ([9414210](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9414210)), closes [#191](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/191) [#190](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/190) [#177](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/177)
- fix crash when base url was missing http:// or https:// ([2ef2166](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/2ef2166))

### Build System

- **gulp:** Watch for lib/\*.js file changes ([0d28013](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0d28013))

### [0.19.4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.19.3...v0.19.4) (2020-01-14)

### Features

- Add search button to find home assisant instances for server config ([8f25ef6](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8f25ef61c14972cdea61f93ad5f631cf47a64ae1))
- **wait-until:** Add ability to use mustache templates for entity id field ([6d9e183](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6d9e183657a0cf3856a608fab9c6db2e2e3f7404)), closes [#189](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/189)

### Bug Fixes

- Fix 'in' conditional ([78a3d22](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/78a3d22f54e80c237e651b1da00f7f7583aeced7))

## [0.19.3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.19.2...v0.19.3) (2020-01-06)

## [0.19.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.19.1...v0.19.2) (2020-01-06)

### Bug Fixes

- **get-history:** Don't send an enddate when using relative time ([d536c3c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d536c3ced8392c9a821e7809e7762cc1413bd041)), closes [#183](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/183)
- **get-history:** Fix for using flatten results with output type split ([38b9c9c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/38b9c9c3267c403532082bbc0b0cf8549576399d))

## [0.19.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.19.0...v0.19.1) (2020-01-04)

### Bug Fixes

- include correct files when publishing to npm ([8f8eb6f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8f8eb6f2f082e562556c08bdbec18e4b6dcf38c7))

# [0.19.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.18.0...v0.19.0) (2020-01-04)

### Bug Fixes

- point changelog to new documentation ([0c1a93e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0c1a93e739df022c65a7ff6b444a6ada4fd30c7a))
- run correct task for convert docs action ([b9b3ee4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b9b3ee494540474c2e13df116c9d182a82c6d9b6))

### Features

- **docs:** Markdown docs will be automattically convert to NR help files ([5abfb62](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5abfb620a39703e00fb0efabec1f06f19c47b46f))

# [0.18.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.17.1...v0.18.0) (2019-12-21)

### Bug Fixes

- Catch rejection for lost connection when unsubbing ([0008406](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/00084065cfe32018c75cdb3f9ef2d57ae0ed933a))

### Features

- **api:** Add debug ouput option ([72cf55b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/72cf55bc94192690e00532d29a6b471532f86201))
- **sensor:** Add the ability to choose how input values are handled ([cbd48b9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/cbd48b9b2b17fa2567f725836a2e9edf9b1658fd))

## [0.17.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.17.0...v0.17.1) (2019-12-11)

### Bug Fixes

- **sensor:** Fix reading attributes object when received in message object ([18849d9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/18849d917984d9449c241ca9a9312dcfdcb98ea6))

# [0.17.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.16.3...v0.17.0) (2019-12-09)

### Bug Fixes

- **call-service:** Remove spaces around entity ids for homeassistant domain ([564670a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/564670ae8f8bac74d773a32d5d672b1692eb7d1c)), closes [#170](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/170)

### Features

- Custom Integration ([#173](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/173)) ([0d9f94e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0d9f94e192d76176d3421fb29ebb79da0472e727))

## [0.16.3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.16.0...v0.16.3) (2019-10-24)

### Bug Fixes

- fix JOI validate format ([24af2d4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/24af2d434b20b91e469f7d22158837a7252fe3c5))

## [0.16.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.16.0...v0.16.2) (2019-10-24)

### Bug Fixes

- fix JOI validate format ([24af2d4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/24af2d434b20b91e469f7d22158837a7252fe3c5))

## [0.16.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.16.0...v0.16.1) (2019-10-24)

### Bug Fixes

- fix JOI validate format ([24af2d4](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/24af2d434b20b91e469f7d22158837a7252fe3c5))

# [0.16.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.15.0...v0.16.0) (2019-10-24)

### Bug Fixes

- check for WS client before listening for events ([8d72dbc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8d72dbcdcbca0a928065e9ee17cd101ee5c004bb)), closes [#158](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/158)
- css changed for NR v1.0 ([41539d7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/41539d7df918f8e7356fa6e6a248ffe255137a46))
- Remove event type from sub list when unsubscribing ([321561d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/321561d324c8f460fc81b1093f3a1859013d9d04))
- **config-server:** Revert ha_events for state_changed event so global context gets updated ([ef0c8d1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ef0c8d1c674e1c46bd89e149254fd168b6456ccd))

### Features

- **call-service:** Add debug flag for more information ([873603b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/873603b29778c824bd3f8b2c72b80964efd440bf))
- **wait-until:** Add trigger time to wait until node in status message ([eeac869](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/eeac86923a0f9402b36a9809201d3e8fdbb864eb)), closes [#157](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/157)
- Add ability to disable caching of autocomplete results ([a90e041](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a90e041da7e7b9ab210d157fe29d622dd750aa0d))

<a name="0.15.0"></a>

# [0.15.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.14.2...v0.15.0) (2019-08-22)

### Bug Fixes

- **get-entities:** error when property value was not set for jsonata ([5125821](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/5125821))
- **trigger-state:** Attribute of other entity undefined in trigger ([a45366f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a45366f)), closes [#148](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/148)

### Features

- **get-entities:** timeSinceChangedMs is not a filterable property ([adfd0dc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/adfd0dc)), closes [#147](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/147)

<a name="0.14.2"></a>

## [0.14.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.14.1...v0.14.2) (2019-08-01)

### Bug Fixes

- **call-service:** render mustache templates for entity id field ([8889355](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8889355))

<a name="0.14.1"></a>

## [0.14.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.14.0...v0.14.1) (2019-07-28)

### Bug Fixes

- **call-service:** fix for validation of data field ([0902162](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0902162))
- **call-service:** homeassistant domain ids needing to be an array ([b118009](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b118009)), closes [#136](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/136)

<a name="0.14.0"></a>

# [0.14.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.13.1...v0.14.0) (2019-07-24)

### Features

- JSONata everywhere ([6424235](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6424235))
- **api:** Add option for data field to be a JSONata Expr ([37b54ce](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/37b54ce))
- **call-service:** Add JSONata option to data field ([8e91f42](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8e91f42))
- **fire-event:** Add option for data field to be a JSONata Expr ([526d083](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/526d083))
- **get-entities:** Allow overriding of config values from payload ([a0fdb96](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/a0fdb96)), closes [#133](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/133)

<a name="0.13.1"></a>

## [0.13.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.13.0...v0.13.1) (2019-07-06)

### Bug Fixes

- Load external js,css for all nodes not only config ([e0f52e0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e0f52e0))

<a name="0.13.0"></a>

# [0.13.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.12.3...v0.13.0) (2019-07-02)

### Features

- **current-state:** Templates are processed in the entity id field ([aed4579](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/aed4579))
- **wait-until:** Allow overriding of config value ([c4d3081](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c4d3081))

<a name="0.12.3"></a>

## [0.12.3](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.12.2...v0.12.3) (2019-06-05)

### Bug Fixes

- **current-state:** fix for none type for state and data location ([79fcf29](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/79fcf29)), closes [#126](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/126)

<a name="0.12.2"></a>

## [0.12.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.12.1...v0.12.2) (2019-06-02)

### Bug Fixes

- **wait-until:** removed leftover code that was breaking events ([4231717](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4231717))

<a name="0.12.1"></a>

## [0.12.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.12.0...v0.12.1) (2019-06-01)

### Bug Fixes

- Remove authorization from static files ([50352c1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/50352c1)), closes [#125](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/125)

<a name="0.12.0"></a>

# [0.12.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.11.0...v0.12.0) (2019-05-31)

### Bug Fixes

- **config-server:** trying to get global namespace before it created ([4472072](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4472072))
- css change for node label ([22c645f](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/22c645f))
- css fixes for 'if state' text boxes ([78a2707](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/78a2707))
- fixed error reporting so catch node could be used ([861c8e8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/861c8e8)), closes [#119](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/119)
- more error reporting fixes ([89346e2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/89346e2))
- Update autocomplete on server change in ui ([c8b2e09](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c8b2e09))

### Features

- if 'if state' = true now outputs to the first output ([9fdc6f5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9fdc6f5))
- **call-service:** Ability to use alt tags for mustache templates ([0624570](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0624570)), closes [#117](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/117)
- **current-state:** Added ability to block input overrides to config ([9d46441](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9d46441))
- **trigger-state:** More options for custom outputs ([3df9c18](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3df9c18))

<a name="0.11.0"></a>

# [0.11.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.10.2...v0.11.0) (2019-05-07)

### Bug Fixes

- **base-node:** fix for using in/not in with context of msg/flow ([49b9c26](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/49b9c26))
- show msg for current state not and not others ([d2c7929](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/d2c7929))
- use relative path for haltif.js for hassio ingress ([beb556a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/beb556a))
- **mustache-context:** Fix for using both states/entity for templates ([4b09811](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4b09811))

### Features

- **current-state:** able to override config entity id from payload ([9217e09](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9217e09)), closes [#115](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/115)

<a name="0.10.2"></a>

## [0.10.2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.10.1...v0.10.2) (2019-04-07)

### Bug Fixes

- **events-all:** only send home_assistant_client events when needed ([67857b5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/67857b5))
- **ha-websocket:** Reset states/servicesLoaded on disconnect ([9af4807](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9af4807))

<a name="0.10.1"></a>

## [0.10.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.10.0...v0.10.1) (2019-04-04)

<a name="0.10.0"></a>

# [0.10.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.9.1...v0.10.0) (2019-04-04)

### Bug Fixes

- **api:** Fix for saving locationType ([bd20bfa](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/bd20bfa))
- **call-service:** Fix for having undefined output location and type ([3a0d8b0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3a0d8b0))
- **wait-until:** fixed scope for setContextValue ([3fdfa27](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3fdfa27))

### Features

- **api:** Allows input to set/override config values ([7296cd2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/7296cd2)), closes [#100](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/100)
- Able to reference entity in comparators ([ece176b](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ece176b))
- **api:** Output type added to http api: binary, json,txt ([9305c7d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/9305c7d))
- **events-all:** Added states_loaded and services_loaded ([b8097b8](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b8097b8))
- **events-all:** Will includes HA client events ([ccf9fbc](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ccf9fbc)), closes [#75](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/75)
- **get-entities:** Added total count of entities as an output option ([3061151](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/3061151))
- **render-template:** Added custom outputs ([66d504d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/66d504d))

<a name="0.9.1"></a>

## [0.9.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.9.0...v0.9.1) (2019-03-09)

### Bug Fixes

- **haltif:** Fix to include contexts on other operators ([1a250b9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/1a250b9))
- **poll-state:** Set default value for updateIntervalUnits ([61f9768](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/61f9768))

<a name="0.9.0"></a>

# [0.9.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.8.0...v0.9.0) (2019-03-09)

### Bug Fixes

- Fix for checking valid entity id ([4ee501e](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/4ee501e))

### Features

- **api:** New node for direct access to api ([ed7341a](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/ed7341a))
- **call-service:** domain and service fields accept templates ([8f86906](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8f86906))
- **get-history:** Add flatten option ([b46a4d5](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/b46a4d5))
- **poll-state:** Added Interval Units ([44f75c0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/44f75c0))
- Access to msg, flow and global context ([e1ce911](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e1ce911))

<a name="0.8.0"></a>

# [0.8.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.7.1...v0.8.0) (2019-02-26)

## Breaking Change

- jinja2 (HA) templates will no longer work in fields where mustache templates are rendered.

### Bug Fixes

- **get-history:** fix backwards compatibility for output location ([8bd6e42](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8bd6e42)), closes [mit/3154f79a5758c74967742e282660dac1decfbe74#r32270616](https://github.com/mit/3154f79a5758c74967742e282660dac1decfbe74/issues/r32270616)
- **mustache-context:** catch error thrown for invalid flow and global var ([38a16fb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/38a16fb))

### Features

- **wait-until:** Added ability to check against current state ([c6343a9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/c6343a9))
- Able to access flow global and states in templates ([e0de7cb](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/e0de7cb))
- hass.io connection delay toggleable ([11c440c](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/11c440c))

<a name="0.7.1"></a>

## [0.7.1](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.7.0...v0.7.1) (2019-02-11)

### Bug Fixes

- **config-server:** Removed needsPermission from static files ([83018e9](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/83018e9))

<a name="0.7.0"></a>

# [0.7.0](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare/v0.6.1...v0.7.0) (2019-02-03)

### Bug Fixes

- Added a check for valid server ([66d8daf](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/66d8daf))
- Fix for nodes to trigger on deploy ([8205236](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/8205236)), closes [#80](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/80)
- **trigger-state:** Fix to show the correct properties for constraints ([62e22fa](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/62e22fa))

### Features

- **current-state:** Added customizable outputs for state and entity ([0a51c5d](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0a51c5d))
- **event-state:** Added Only output on state change ([0707d72](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/0707d72))
- **wait-until:** New 'Wait Until' Node ([6717972](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/commit/6717972)), closes [#82](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/82)

## [0.6.1] 2019.1.18

### Fixes

- Fixed validation error for the **get-history** node
- Fixed poll-state node not waiting for getComparatorResult

## [0.6.0] 2019.1.18

### New Features

- The **call-service** node autocomplete for `entity_id` now handles multiple entities
- The properties field of a **trigger-state** node now has autocomplete
- Added a new comparator, 'in group', to the **get-entities** node
- **Get-history** node can use a relative time string for its date fields

### Added

- A more verbose error message for the autocomplete error when the server config hasn't been deployed
- More informative error message for the **call-service** node when there's an API error

### Changed

- Change the connect timeout for hass.io users so it doesn't bombard the proxy when attempting to connect. ([#76](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/76))

### Fixed

- HomeAssistant object updated before firing state_change event ([#74](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/74))
- Fixed HTTP API so it returns an empty string and not the response object when res.data is empty.
  ([#78](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/78))

## [0.5.1] 2018.12.29

### Fixed

- Fixed `get-entities` to use custom label if valid
- Correct possessive apostrophe in trigger state node constraint list ([@albertnis](https://github.com/albertnis))
- Fixed condition where wildcard type state changes fired before current states were actually saved
- Fixed onDeploy for trigger-state node when using substring/regex for entity id

## [0.5.0] 2018.12.18

### New Features

- Added secondary outputs for `halt if` logic for current-state, events-state, and poll-state nodes
- Call-service node now has the option for custom location output or no output
- New node `get-entities`: Get entities based on search criteria with 3 different output options

### Added

- Added Spinner UI element to poll-state node

### Changed

- Refactored the UI for `halt if` logic into an external file and loaded on demand

### Fixed

- Fixed the handling of multiple entity ids for the homeassistant domain for the call-service node Fixed #57

## [0.4.3] 2018.12.9

### Fixed

- Make Server Id is not empty when performing autocomplete ajax call for `get history` node ([@rchl](https://github.com/rchl))

## [0.4.2] 2018.12.9

### Fixed

- Make Server Id is not empty when performing autocomplete ajax call

## [0.4.1] 2018.12.9

### Fixed

- Make sure `halt if` logic has default starting values

## [0.4.0] 2018.12.8

### New Features

- Ability to cast the `state` of event entities and payload to String/Number/Boolean
- Changed `halt if` logic to be able to use different comparators to check the state for current-state, and events-state-change nodes
- Poll-state now has `halt if` logic

### Added

- Added status times for success and error messages for the `get template` node ([@jonathanadams](https://github.com/jonathanadams))
- Added timeSinceChangedMs to current-state, events-state, and trigger-state nodes `entity.timeSinceChangedMs`

### Fixed

- Autocomplete to use the correct entities/services if more than one server is setup ([#49](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/49))

## [0.3.1] 2018.11.18

### Added

- Added mustache dependency

## [0.3.0] 2018.11.18

### New Features

- Entity Id now has autocomplete for the Call Service node.
- Trigger node now can be filtered by substring/exact/regex.
- Call Service and Fire Event nodes are now able to render [mustache templates](https://github.com/janl/mustache.js) in the data property. Template also work on the new entity id field for the Call Service node.

### Added

- Request/Sending status to Call Service, Fire Event, Get History and Get Template nodes.

### Changed

- Call Service node won't send message until it receives a response from HA.
- Fire Event node won't send message until it receives a response from HA.

## [0.2.1] 2018.11.11

### Changed

- Reverted home-assistant-js-websocket to version 3.1.6 because hass.io proxy reconnect errors popped back up in ^3.2.0

## [0.2.0] 2018.11.6

### New Features

- Ability to allow Unauthorized SSL Certificates configurable via the server config
- Added override `msg.data` control to current-state node ([@thejta](https://github.com/thejta))
- Config for Hass.io users is now just a single checkbox
- Added autocomplete to the entity id field for the get-history node

### Added

- Base URL will now show validation error if not in an acceptable format

### Fixed

- Files should now get linted correctly on staging

## [0.1.3] 2018.10.28

### Changed

- Refactored the connection process for the WebSocket. Now shows Connecting, Connected, and Disconnected. Connected is now shown only after it has successfully authenticated with Home Assistant.
- Load the full Services object from Home Assistant on load
- Only process State and Services objects if they're not empty

## [0.1.2] 2018.10.18

### Security

- Added permission checks for the httpAdmin endpoints for autocomplete [Fixes #7](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/7)

## [0.1.1] 2018.10.11

### Added

- More tests for fire-event node
- Added coverage/ and travis.yml to .npmignore

### Fixed

- Poll-state node will stop triggering if not connected to Home Assistant
- Setting server global context states on data load

## [0.1.0] 2018.10.8

### Added

- Support for reading the HASSIO_TOKEN from hass.io and using that in the server config if the server URL is the hass.io proxy

### Fixed

- Use the correct hass.io proxy url for websockets

## [0.0.7] 2018.10.7

### Fixed

- Added more checks to see if server is selected before calling "GET /homeassistant/entities" for call-server, current-state and poll-state nodes

## [0.0.6] 2018.10.6

### Added

- Added Output Initially / On Deploy for trigger-state node
- Added Output Initially / On Deploy for events: state node
- Added config for Github stale bot
- Added config and base code for coveralls code coverage reporting
- Added a few more test cases

### Fixed

- Poll state node to wait for a state before triggering when Output Initially is checked
- Close WebSocket when Deploying before creating a new connection

## [0.0.5] 2018.10.5

### Added

- Linting and formating into pre-commit hooks using eslint and prettier
- More logging to the testing of the connection to Home Assistant
- Boilerplate for adding tests

### Fixed

- Undefined string in call-service node
- Forgot to reference class function in fire-event node

## [0.0.4] - 2018.9.31

### Added

- json editor to call-service node data input
- Fire Event node to send events

### Changed

- host and access token/password credentials are now encrypted and stored in the node-red cred file. This also stops them from being exported in flows.

## [0.0.3] - 2018.9.26

### Fixed

- Fix for autocomplete xhr call showing undefined for httpAdminRoot. Not going to assume that httpAdminRoot is defined. [zachowj/node-red-contrib-home-assistant-websocket/issues/2](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/2)

## [0.0.2] - 2018.9.23

### Added

- Ability to filter event type from within the 'events: all' node
- Better error handling for refused connections and incorrect access token/password

### Changed

- Docker config to use Home Assistant 0.78.3 and node-red 8.12.0

### Fixed

- The ignoring of custom root path if set in node-red - [AYapejian/node-red-contrib-home-assistant/issues/41](https://github.com/AYapejian/node-red-contrib-home-assistant/issues/41)

## [0.0.1] - 2018.9.20

### Added

- Integrated [AYapejian/node-home-assistant](https://github.com/AYapejian/node-home-assistant) minus the CLI
- Ability to use Home Assistant long-lived access tokens

### Changed

- 'events: all', 'events: state', and 'trigger: state' to use websocket instead of the events stream
- 'poll state', 'call service', and 'current state' to use websocket instead of REST API
