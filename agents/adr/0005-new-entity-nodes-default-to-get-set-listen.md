# New entity nodes default to Get, Set and Listen

A new entity node is a value entity: it has Get, Set and Listen modes, and reuses the value entity module (`src/common/valueEntity/`) with its own Set. This lets several nodes share one entity, and lets flows read and react to it from Node-RED's copy of the value, including while Home Assistant is away.

A Set-only node was rejected as the default. It saves little, since the module already provides Get and Listen. An exception is fine when the modes don't make sense for an entity; say why when making one.
