from datetime import datetime

from pydantic import BaseModel, field_serializer

from server.constants import StockMovementType

### --------------------------------------------------###

class StockMovement(BaseModel):
    timestamp: datetime
    product_id: int
    change: int
    stock_after: int
    movement_type: StockMovementType
    order_id: int | None = None

    @field_serializer("movement_type")
    def show_type_name(self, movement_type: StockMovementType) -> str:
        return movement_type.name

