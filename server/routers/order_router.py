from fastapi import APIRouter, status, Depends, Response
from sqlalchemy.orm import Session

from server.services import order_service, report_service
from server.schemas.order_schema import OrderCreate, OrderResponse, OrderUpdate
from server.database import get_db
from server.models import Order, User
from server.constants import UserRole
from server.api.deps import RoleChecker

### --------------------------------------------------###

router = APIRouter(prefix = "/orders", tags = ["Orders"])

@router.post("", response_model = OrderResponse, status_code = status.HTTP_201_CREATED)
def create_order(order_in: OrderCreate, db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.COMMERCIAL, UserRole.ADMIN]))):
    created_order: Order = order_service.create_order(db = db, order_data = order_in, user_id = current_user.id) 
    return created_order

@router.get("", response_model = list[OrderResponse], status_code = status.HTTP_200_OK)
def get_orders(order_by: str = "id", sort_order: str = "asc", customer: str | None = None, db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.ADMIN, UserRole.COMMERCIAL, UserRole.WAREHOUSE]))) -> list[Order]:
    orders: list[Order] = order_service.get_orders(order_by = order_by, sort_order = sort_order, customer = customer, db = db, current_user = current_user)
    return orders

@router.delete("/{order_id}", status_code = status.HTTP_204_NO_CONTENT)
def delete_order(order_id: int, db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.ADMIN]))):
    order_service.delete_order(order_id = order_id, db = db)

@router.put("/{order_id}", response_model = OrderResponse, status_code = status.HTTP_200_OK)
def update_order(order_id: int, order_in: OrderUpdate, db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.ADMIN, UserRole.COMMERCIAL]))):
    order = order_service.update_order(order_id = order_id, order_in = order_in, db = db, current_user = current_user)
    return order

@router.get("/{order_id}/report", status_code = status.HTTP_200_OK)
def create_report(order_id: int, format: str = "pdf", db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.ADMIN, UserRole.WAREHOUSE, UserRole.COMMERCIAL]))):
    file_bytes, media_type, file_extension, signature = report_service.create_report(order_id = order_id, format = format, db = db, current_user = current_user)

    return Response(
        content = file_bytes,
        media_type = media_type,
        headers={"Content-Disposition": f'attachment; filename="order_{order_id}_invoice.{file_extension}"',
                 "X-Signature": signature}

    )


    