"""Run with the Python inside the Home Assistant image, see selector-layer.ts.

`services` prints every shipped services.yaml as `get_services` would describe
it. `validate` reads `[{domain, service, field, value}]` and prints each value's
refusal by that field's selector, or null.
"""

import asyncio
import json
import sys
import tempfile
from pathlib import Path

import probatio

from homeassistant import components
from homeassistant.const import __version__
from homeassistant.core import HomeAssistant
from homeassistant.helpers.selector import selector
from homeassistant.helpers.service import _SERVICES_SCHEMA
from homeassistant.util.yaml import load_yaml_dict


def shipped():
    """The path of each integration's services.yaml, by domain."""
    return {
        path.parent.name: path
        for root in components.__path__
        for path in sorted(Path(root).glob("*/services.yaml"))
    }


def load(path):
    try:
        return load_yaml_dict(str(path))
    except Exception as error:
        raise RuntimeError(f"Cannot load {path}") from error


def services():
    found = {}
    for domain, path in shipped().items():
        try:
            found[domain] = _SERVICES_SCHEMA(load(path))
        except probatio.Invalid as error:
            raise RuntimeError(f"Invalid {path}") from error
    return {"version": __version__, "services": found}


def fields(definition):
    """Every field of an action by name, those inside sections included."""
    for name, field in (definition.get("fields") or {}).items():
        if "fields" in field:
            yield from fields(field)
        else:
            yield name, field


def refusals(checks):
    # the file as shipped: `selector()` doesn't take the config back once
    # `services` has turned its enum names into numbers
    paths = shipped()
    loaded = {}
    for check in checks:
        domain = check["domain"]
        if domain not in loaded:
            loaded[domain] = load(paths[domain])
        field = dict(fields(loaded[domain][check["service"]]))[check["field"]]
        validate = selector(field["selector"])
        try:
            validate(check["value"])
        except probatio.Invalid as error:
            yield str(error)
        else:
            yield None


if sys.argv[1] == "services":
    result = services()
else:
    checks = json.load(sys.stdin)

    # the `template` selector only validates with a Home Assistant in the event
    # loop; this one is never started
    async def validate():
        HomeAssistant(tempfile.mkdtemp())
        return list(refusals(checks))

    result = asyncio.run(validate())
# `example` in a services.yaml can be a date
print(json.dumps(result, default=str))
