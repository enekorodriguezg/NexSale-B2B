"""Warehouse UDP server (R16): answers stock queries with single datagrams.

Protocol (one datagram per request and per answer, UTF-8):
    STOCK <sku>  ->  "OK <stock>"  or  "ERR <message>"

Run (from the project folder, with MySQL running in Docker):
    MYSQL_HOST=127.0.0.1 ./dist/nexsale-udp-server
"""

import os
import logging
import socketserver

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from server.database import SessionLocal
from server.models import Product

### --------------------------------------------------###

HOST = "0.0.0.0"
PORT = int(os.getenv("UDP_PORT", "9001"))
MAX_REQUEST_SIZE = 256

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("nexsale.udp")

### --------------------------------------------------###

def _stock_answer(sku: str) -> str:
    try:
        with SessionLocal() as db:
            product = db.execute(select(Product).where(Product.sku == sku)).scalar_one_or_none()
    except SQLAlchemyError:
        logger.exception(f"Database error while reading the stock of {sku}")
        return "ERR The database is not available"

    if product is None:
        return f"ERR Product with sku {sku} not found"

    return f"OK {product.stock}"

### --------------------------------------------------###

class WarehouseUDPHandler(socketserver.BaseRequestHandler):

    def handle(self) -> None:
        data, sock = self.request
        line = data[:MAX_REQUEST_SIZE].decode("utf-8", errors = "replace").strip()
        logger.info("%s:%s -> %s", self.client_address[0], self.client_address[1], line)

        command, _, sku = line.partition(" ")
        if command.upper() == "STOCK" and sku.strip():
            answer = _stock_answer(sku = sku.strip())
        else:
            answer = "ERR Unknown command. Use STOCK <sku>"

        sock.sendto(answer.encode("utf-8"), self.client_address)

class WarehouseUDPServer(socketserver.ThreadingUDPServer):
    allow_reuse_address = True
    daemon_threads = True

if __name__ == "__main__":
    with WarehouseUDPServer((HOST, PORT), WarehouseUDPHandler) as server:
        logger.info(f"Warehouse UDP listening on {PORT}")
        server.serve_forever()
