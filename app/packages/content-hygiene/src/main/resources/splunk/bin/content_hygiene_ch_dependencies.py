"""One persistent handler per script, with a fixed operation."""
import importlib.util
import os
from splunk.persistconn.application import PersistentServerConnectionApplication

# Splunk loads handlers by filename, not as a package. Resolve only our sibling.
_spec = importlib.util.spec_from_file_location(
    'content_hygiene_mcp', os.path.join(os.path.dirname(__file__), 'content_hygiene_mcp.py'))
_module = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_module)
QueryHandler = _module.QueryHandler


class Dependencies(QueryHandler, PersistentServerConnectionApplication):
    tool = 'dependencies'
