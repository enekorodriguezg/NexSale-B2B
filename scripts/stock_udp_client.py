"""Warehouse UDP client (R16): asks stock_udp_server.py for the stock of a product.

Only uses the standard library. UDP does not guarantee delivery, so the client
waits a few seconds for the answer and retries before giving up.

Usage:
    python scripts/stock_udp_client.py <sku>

Server address: NEXSALE_UDP_HOST (default localhost) and NEXSALE_UDP_PORT (default 9001).
"""

import os
import socket
import sys

### --------------------------------------------------###

HOST = os.getenv("NEXSALE_UDP_HOST", "localhost")
PORT = int(os.getenv("NEXSALE_UDP_PORT", "9001"))
TIMEOUT_SECONDS = 2
ATTEMPTS = 3
BUFFER_SIZE = 1024

### --------------------------------------------------###

def ask_stock(sku: str) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.settimeout(TIMEOUT_SECONDS)

        for attempt in range(1, ATTEMPTS + 1):
            sock.sendto(f"STOCK {sku}".encode("utf-8"), (HOST, PORT))
            try:
                data, _ = sock.recvfrom(BUFFER_SIZE)
                break
            except socket.timeout:
                print(f"No answer (attempt {attempt}/{ATTEMPTS} attempts)")

        else:
            raise RuntimeError(f"The server did not answer after {ATTEMPTS} attempts")

    status, _, value = data.decode("utf-8").partition(" ")
    if status != "OK":
        raise RuntimeError(value)

    return int(value)


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    try:
        print(f"Stock of {sys.argv[1]}: {ask_stock(sys.argv[1])}")

    except (OSError, RuntimeError) as e:
        print(f"Error: {e}", file = sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())