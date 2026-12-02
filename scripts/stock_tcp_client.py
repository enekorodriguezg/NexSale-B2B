"""Warehouse TCP client (R15): a separate application that talks to stock_tcp_server.py.

Only uses the standard library, so it can run on any computer with Python.

Usage:
    python scripts/stock_tcp_client.py stock <sku>
    python scripts/stock_tcp_client.py log [output_file]

Server address: NEXSALE_TCP_HOST (default localhost) and NEXSALE_TCP_PORT (default 9000).
"""

import os
import socket
import struct
import sys

### --------------------------------------------------###

HOST = os.getenv("NEXSALE_TCP_HOST", "localhost")
PORT = int(os.getenv("NEXSALE_TCP_PORT", "9000"))
CHUNK_SIZE = 4096
TIMEOUT_SECONDS = 10

### --------------------------------------------------###

def _read_line(sock_file) -> str:
    return sock_file.readline().decode("utf-8").strip()

### --------------------------------------------------###

def ask_stock(sku: str) -> int:
    with socket.create_connection((HOST, PORT), timeout = TIMEOUT_SECONDS) as sock:
        sock.sendall(f"STOCK {sku}\n".encode("utf-8"))
        with sock.makefile("rb") as sock_file:
            answer = _read_line(sock_file)

    status, _, value = answer.partition(" ")
    if status != "OK":
        raise RuntimeError(value)

    return int(value)

def download_log(output_file: str) -> int:
    with socket.create_connection((HOST, PORT), timeout = TIMEOUT_SECONDS) as sock:
        sock.sendall(b"LOG\n")
        with sock.makefile("rb") as sock_file:
            answer = _read_line(sock_file)
            status, _, value = answer.partition(" ")
            if status != "OK":
                raise RuntimeError(value)

            size = int(value)
            received = 0
            with open(output_file, "wb") as out:
                while received < size:
                    chunk = sock_file.read(min(CHUNK_SIZE, size - received))
                    if not chunk:
                        raise RuntimeError(f"Connection closed after {received} of {size} bytes")
                    out.write(chunk)
                    received += len(chunk)
                    print(f"\rReceived {received}/{size} bytes ({received * 100 // size}%)", end = "")

            print()
    return size

def describe_log(file_name: str) -> str:
    with open(file_name, "rb") as file:
        magic, version, record_size = struct.unpack("<4sHH", file.read(8))
        records = (os.path.getsize(file_name) - 8) // record_size

    return f"Format {magic.decode()} v{version}: {records} stock movements of {record_size} bytes"

def main() -> int:
    if len(sys.argv) >= 3 and sys.argv[1] == "stock":
        try:
            print(f"Stock of {sys.argv[2]}: {ask_stock(sys.argv[2])}")

        except (OSError, RuntimeError) as e:
            print(f"Error: {e}", file = sys.stderr)
            return 1

        return 0

    if len(sys.argv) >=2 and sys.argv[1] == "log":
        output_file = sys.argv[2] if len(sys.argv) >= 3 else "stock_movements_copy.bin"
        try:
            size = download_log(output_file)
            print(f"Saved {size} bytes in {output_file}")
            print(describe_log(output_file))

        except (OSError, RuntimeError) as e:
            print(f"Error: {e}", file = sys.stderr)
            return 1

        return 0

    print(__doc__)
    return 2

if __name__ == "__main__":
    sys.exit(main())
