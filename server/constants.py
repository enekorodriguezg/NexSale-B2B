from enum import Enum, IntEnum

### --------------------------------------------------###

class UserRole(str, Enum):
    COMMERCIAL = "commercial"
    ADMIN = "admin"
    WAREHOUSE = "warehouse"

class OrderStatus(str, Enum):
    PENDING = "pending"
    SHIPPED = "shipped"
    CANCELLED = "cancelled"
    COMPLETED = "completed"

class StockMovementType(IntEnum):
    ORDER_CREATED = 1
    ORDER_CANCELLED = 2
    ORDER_DELETED = 3
    MANUAL_ADJUSTMENT = 4
