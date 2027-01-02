#### Groups

Conditions are combined in groups, and groups can be nested:

| Group | Passes when          |
| ----- | -------------------- |
| `and` | all conditions pass  |
| `or`  | any condition passes |
| `not` | no condition passes  |

A group without conditions is ignored.

#### Operators

| Operator                                               | Passes when the value                                                                                                      |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `is`, `is not`                                         | equals, or doesn't equal, the given value. Compared as numbers if the value is one.                                        |
| `greater than`, `less than` and their `or equal` forms | compares that way as a number                                                                                              |
| `between`                                              | is between two numbers, including both                                                                                     |
| `in`, `not in`                                         | equals one of, or none of, the given values or the items of a list                                                         |
| `contains`, `starts with`, `ends with`                 | has that text in it, at its start or at its end                                                                            |
| `does not contain`                                     | doesn't have that text in it                                                                                               |
| `regex`                                                | matches the regular expression                                                                                             |
| `is true`, `is false`                                  | is, or isn't, `true` or one of the server's [State Boolean](/node/config-server.md#state-boolean) values, ignoring case    |
| `is null`, `is not null`                               | is, or isn't, `null`. A property that isn't set fails both. Unlike the switch node's `is null`, `undefined` doesn't count. |

A value can be a `string`, `number`, `boolean` or JSONata expression, a `flow` or `global` context value, or a property of the state of the entity the node listens to or reads: its current state (`entity.`) and, where the node has one, its previous state (`prevEntity.`).

#### Cast

Conditions that test a property of an entity's state can have a **Cast**, added with **Add cast** in the condition's menu. It converts the value being tested to a `string`, `number`, `boolean` or HA boolean before the operator is applied. It doesn't convert the values it is compared with. `is null` and `is not null` ignore it.

#### Missing data and errors

A condition fails when the entity doesn't exist, the property isn't set, or the previous state it needs doesn't exist, whatever the operator. Put it in a `not` group to make it pass instead.

An enabled **Entity State** condition that names an entity Home Assistant doesn't have is listed as an issue in the Home Assistant sidebar, and cleared once the entity appears.

An error, such as an invalid JSONata or regular expression, is reported by the node and no message is sent on either output.
