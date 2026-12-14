"""Serve the unbundled browser test modules on loopback."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import sys


class ModuleServer(ThreadingHTTPServer):
    # Older Python releases queue only five connections. A single module
    # graph can open six at once, even with just one Playwright worker.
    request_queue_size = 128


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"


if __name__ == "__main__":
    with ModuleServer(("127.0.0.1", int(sys.argv[1])), Handler) as server:
        server.serve_forever()
