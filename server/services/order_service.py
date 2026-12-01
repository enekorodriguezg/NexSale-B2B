from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from typing import Sequence

from server.schemas.order_schema import OrderCreate, OrderUpdate
from server.models import Order, Product, User, OrderItem
from server.constants import UserRole, OrderStatus
from server.schemas.stock_movement_schema import StockMovement
from server.constants import StockMovementType
from server.services import stock_movement_service

### --------------------------------------------------###

def get_order_by_id(order_id: int, db: Session) -> Order | None:
    stmt = select(Order).where(Order.id == order_id)
    return db.execute(stmt).scalar_one_or_none()
    
### --------------------------------------------------###

def create_order(db: Session, order_data: OrderCreate, user_id: int) -> Order:

    try:
        db_items: list[OrderItem] = []
        movements: list[StockMovement] = []

        sorted_items = sorted(order_data.items, key=lambda x: x.product_id) #For safer locking during coocurring transactions

        for item in sorted_items:
            stmt = select(Product).where(Product.id == item.product_id).with_for_update()
            product = db.execute(stmt).scalar_one_or_none()

            if not product:
                raise HTTPException(
                    status_code = status.HTTP_404_NOT_FOUND,
                    detail = f"Product with ID {item.product_id} not found"
                )

            if not product.has_enough_stock(item.quantity):
                raise HTTPException(
                    status_code = status.HTTP_400_BAD_REQUEST,
                    detail = (
                        f"Insufficient stock for '{product.name}' ID: {product.id}"
                        f"Available: {product.stock}, requested: {item.quantity}"
                    )
                )

            #Update stock
            product.reduce_stock(item.quantity)

            movements.append(StockMovement(
                timestamp = datetime.now(), product_id = product.id, change = -item.quantity,
                stock_after = product.stock, movement_type = StockMovementType.ORDER_CREATED
            ))

            #Item creation in memory
            order_item = OrderItem(
                product_id = product.id,
                quantity = item.quantity,
                unit_price = product.base_price
            )
            db_items.append(order_item)

        #Order creation and base total update
        new_order = Order(
            user_id = user_id,
            customer_name = order_data.customer_name,
            customer_tax_id = order_data.customer_tax_id,
            items = db_items,
        )
        new_order.calculate_total()

        #DataBase Update
        db.add(new_order)
        db.commit()
        db.refresh(new_order)

        for movement in movements:
            movement.order_id = new_order.id
            stock_movement_service.append_movements(movements)

        return new_order

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()

        raise HTTPException(
            status_code = status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail = "An unexpected error occurred while processing the order"
        ) from e


def get_orders(order_by: str, sort_order: str, customer: str | None, db: Session, current_user: User) -> list[Order]:

    allowed_columns: list[str] = ["id", "base_total", "created_at", "status"]
    if order_by not in allowed_columns:
        raise HTTPException(
            status_code = status.HTTP_400_BAD_REQUEST,
            detail = "Invalid column for order"
        )

    sort_column = getattr(Order, order_by)

    if sort_order.lower() == "desc":
        sort_criteria = sort_column.desc()

    else:
        sort_criteria = sort_column.asc()

    if current_user.role == UserRole.COMMERCIAL:
        stmt = select(Order).where(Order.user_id == current_user.id)
    else:
        stmt = select(Order)

    if customer is not None:
        stmt = stmt.where(Order.customer_name.contains(customer))

    stmt = stmt.order_by(sort_criteria)
    orders: list[Order] = list(db.scalars(stmt).all())

    return orders


def delete_order(order_id: int, db: Session) -> None:
    try:
        order = get_order_by_id(order_id = order_id, db = db)
        if not order:
            raise HTTPException(
                status_code = status.HTTP_404_NOT_FOUND,
                detail = f"Order with ID {order_id} not found"
            )

        movements: list[StockMovement] = []

        if order.status not in (OrderStatus.CANCELLED, OrderStatus.COMPLETED):
            for item in sorted(order.items, key = lambda x: x.product_id):
                stmt = select(Product).where(Product.id == item.product_id).with_for_update()
                product = db.execute(stmt).scalar_one()
                product.increase_stock(item.quantity)
                movements.append(StockMovement(
                    timestamp = datetime.now(), product_id = product.id, change = item.quantity,
                    stock_after = product.stock, movement_type = StockMovementType.ORDER_DELETED, order_id = order.id
                ))
            
        db.delete(order)
        db.commit()
        stock_movement_service.append_movements(movements)

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code = status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail = "An error occurred"
        )

def update_order(order_id: int, order_in: OrderUpdate, db: Session, current_user: User) -> Order:
    try:
        order = get_order_by_id(order_id = order_id, db = db)
        if not order:
            raise HTTPException(
                status_code = status.HTTP_404_NOT_FOUND,
                detail = f"Order with order ID {order_id} not found"
            )

        if current_user.role == UserRole.COMMERCIAL and order.user_id != current_user.id:
            raise HTTPException(
                status_code = status.HTTP_403_FORBIDDEN,
                detail = "You can only modify your own orders"
            )
        
        movements: list[StockMovement] = []

        if order.status in (OrderStatus.CANCELLED, OrderStatus.COMPLETED):
            raise HTTPException(
                status_code = status.HTTP_409_CONFLICT,
                detail = "Cancelled or completed orders can not be modified"
            )

        if order_in.customer_name is not None:
            order.customer_name = order_in.customer_name

        if order_in.customer_tax_id is not None:
            order.customer_tax_id = order_in.customer_tax_id

        if order_in.status is not None:
            if order_in.status == OrderStatus.CANCELLED:
                for item in sorted(order.items, key = lambda x: x.product_id):
                    stmt = select(Product).where(Product.id == item.product_id).with_for_update()
                    product = db.execute(stmt).scalar_one()
                    product.increase_stock(item.quantity)
                    movements.append(StockMovement(
                        timestamp = datetime.now(), product_id = product.id, change = item.quantity,
                        stock_after = product.stock, movement_type = StockMovementType.ORDER_CANCELLED, order_id = order.id
                    ))                  

            order.status = order_in.status.value

        db.commit()
        db.refresh(order)
        stock_movement_service.append_movements(movements)
        return order

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code = status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail = "An error occurred"
        ) from e
        





