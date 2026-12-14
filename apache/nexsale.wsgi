"""Entry point of the REST service inside Apache (mod_wsgi, R21).

mod_wsgi loads this file in its daemon process and calls "application" for every request.
FastAPI is an ASGI application, so a2wsgi adapts it to the WSGI interface that mod_wsgi speaks.
"""

import os
import sys

APP_DIR = "/app"

os.chdir(APP_DIR)
sys.path.insert(0, APP_DIR)

from a2wsgi import ASGIMiddleware

from server.main import app

application = ASGIMiddleware(app) # pyright: ignore[reportArgumentType]
