"""Warehouse TCP server (R15): a separate application that answers stock queries.

Protocol (one text line per request, UTF-8):
    STOCK <sku>  ->  "OK <stock>"               simple data types: text in, integer out
    LOG          ->  "OK <size>" + <size> bytes  stream: the binary stock movements file (R6)
    On error     ->  "ERR <message>"

Run (from the project folder, with MySQL running in Docker):
    MYSQL_HOST=127.0.0.1 ./dist/nexsale-tcp-server
"""

import os
import logging
import socketserver

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from server.database import SessionLocal
from server.models import Product
from server.core.config import STOCK_MOVEMENT_FILE

### --------------------------------------------------###

HOST = "0.0.0.0"
PORT = int(os.getenv("TCP_PORT", "9000"))
CHUNK_SIZE = 4096

logging.basicConfig(level = logging.INFO, format = "%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("nexsale.tcp")

### --------------------------------------------------###

class WarehouseRequestHandler(socketserver.StreamRequestHandler):

    def handle(self) -> None:
        client = f"{self.client_address[0]}:{self.client_address[1]}"
        line = self.rfile.readline(256).decode("utf-8").strip()
        logger.info("%s -> %s", client, line)

        command, _, argument = line.partition(" ")
        command = command.upper()

        if command == "STOCK" and argument:
            self._send_stock(sku = argument.strip())
        elif command == "LOG":
            self._send_log()
        else:
            self._send_line("ERR Unknown command. Use: STOCK <sku> | LOG")

    def _send_line(self, text: str) -> None:
        self.wfile.write(f"{text}\n".encode("utf-8"))

    def _send_stock(self, sku: str) -> None:
        try:
            with SessionLocal() as db:
                product = db.execute(select(Product).where(Product.sku == sku)).scalar_one_or_none()

        except SQLAlchemyError:
            logger.exception(f"Database error while reading the stock of {sku}")
            self._send_line("ERR The database is not available")

        if product is None:
            self._send_line(f"ERR Product with sku {sku} not found")
        else:
            self._send_line(f"OK {product.stock}")

    def _send_log(self) -> None:
        if not STOCK_MOVEMENT_FILE.exists():
            self._send_line("ERR There are no stock movements yet")
            return

        size = STOCK_MOVEMENT_FILE.stat().st_size
        self._send_line(f"OK {size}")

        with open(STOCK_MOVEMENT_FILE, "rb") as file:
            remaining = size
            while remaining > 0:
                chunk = file.read(min(CHUNK_SIZE, remaining))
                if not chunk:
                    break
                self.wfile.write(chunk)
                remaining -= len(chunk)

class WarehouseServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

if __name__ == "__main__":
    with WarehouseServer((HOST, PORT), WarehouseRequestHandler) as server:
        logger.info(f"Warehouse TCP server listening on port {PORT}")
        server.serve_forever()
