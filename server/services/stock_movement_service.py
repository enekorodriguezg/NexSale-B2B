import struct
import threading
import logging
from datetime import datetime

from fastapi import HTTPException, status

from server.schemas.stock_movement_schema import StockMovement
from server.constants import StockMovementType
from server.core.config import STOCK_MOVEMENT_FILE

### --------------------------------------------------###

MAGIC = b"NXSM"
VERSION = 1
HEADER = struct.Struct("<4sHH")
RECORD = struct.Struct("<dIiIBI")

_file_lock = threading.Lock()
logger = logging.getLogger("nexsale.stock")

### --------------------------------------------------###

def _pack(movement: StockMovement) -> bytes:
    return RECORD.pack(
        movement.timestamp.timestamp(),
        movement.product_id,
        movement.change,
        movement.stock_after,
        movement.movement_type,
        movement.order_id or 0
    )

def _unpack(data: bytes) -> StockMovement:
    timestamp, product_id, change, stock_after, movement_type, order_id = RECORD.unpack(data)
    return StockMovement(
        timestamp = datetime.fromtimestamp(timestamp),
        product_id = product_id,
        change = change,
        stock_after = stock_after,
        movement_type = StockMovementType(movement_type),
        order_id = order_id or None
    )

### --------------------------------------------------###

def append_movements(movements: list[StockMovement]) -> None:
    if not movements:
        return
    try:
        with _file_lock:
            STOCK_MOVEMENT_FILE.parent.mkdir(parents = True, exist_ok = True)
            is_new_file = not STOCK_MOVEMENT_FILE.exists()
            with open(STOCK_MOVEMENT_FILE, "ab") as file:
                if is_new_file:
                    file.write(HEADER.pack(MAGIC, VERSION, RECORD.size))
                for movement in movements:
                    file.write(_pack(movement = movement))

    except OSError as e:
        logger.error("Could not write the stock movements log: %s", e)

def read_movements(product_id: int | None = None) -> list[StockMovement]:
    with _file_lock:
        if not STOCK_MOVEMENT_FILE.exists():
            return []
        data = STOCK_MOVEMENT_FILE.read_bytes()

    if len(data) < HEADER.size:
        raise HTTPException(
            status_code = status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail = "The stock movements file is corrupted (incomplete header)"
        )

    magic, version, record_size = HEADER.unpack_from(data, 0)
    if magic != MAGIC or version != VERSION or record_size != RECORD.size:
        raise HTTPException(
            status_code = status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail = "The stock movements file has an unknown format"
        )

    movements: list[StockMovement] = []
    for offset in range (HEADER.size, len(data) - RECORD.size + 1, RECORD.size):
        movement = _unpack(data[offset : offset + RECORD.size])
        if product_id is None or movement.product_id == product_id:
            movements.append(movement)

    return movements
