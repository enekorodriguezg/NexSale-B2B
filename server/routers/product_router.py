from fastapi import APIRouter, status, Depends, UploadFile, Response
from sqlalchemy.orm import Session

from server.database import get_db
from server.models import Product, User
from server.services import product_service
from server.schemas.product_schema import ProductCreate, ProductResponse, ProductUpdate
from server.api.deps import RoleChecker
from server.constants import UserRole
from server.schemas.exchange_schema import ProductPrices
from server.schemas.stock_movement_schema import StockMovement

### --------------------------------------------------###

router = APIRouter(prefix = "/products", tags = ["Products"])

@router.get("", response_model = list[ProductResponse], status_code = status.HTTP_200_OK)
def get_products(order_by: str = "id", sort_order: str = "asc", category: str | None = None, db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.ADMIN, UserRole.COMMERCIAL, UserRole.WAREHOUSE]))):
    products: list[Product] = product_service.get_all_products(order_by = order_by, sort_order = sort_order, category = category, db = db)
    return products

@router.post("", response_model = ProductResponse, status_code = status.HTTP_201_CREATED)
def create_product(product_in: ProductCreate, db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.ADMIN, UserRole.WAREHOUSE]))):
    created_product = product_service.create_product(product_in = product_in, db = db)
    return created_product

@router.delete("/{product_id}", status_code = status.HTTP_204_NO_CONTENT)
def delete_product(product_id: int, db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.ADMIN, UserRole.WAREHOUSE]))):
    product_service.delete_product(product_id = product_id, db = db)

@router.put("/{product_id}", response_model = ProductResponse, status_code = status.HTTP_200_OK)
def update_product(product_id: int, product_in: ProductUpdate, db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.ADMIN, UserRole.WAREHOUSE]))):
    product = product_service.update_product(product_id = product_id, product_in = product_in, db = db)
    return product

@router.put("/{product_id}/image", response_model = ProductResponse, status_code = status.HTTP_200_OK)
async def insert_image(product_id: int, file: UploadFile, db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.ADMIN, UserRole.WAREHOUSE]))):
    image_bytes = await file.read()
    content_type = file.content_type
    product = product_service.insert_image(product_id = product_id, image = image_bytes, content_type = content_type, db = db)
    return product

@router.get("/{product_id}/image", status_code = status.HTTP_200_OK)
def get_product_image(product_id: int, db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.ADMIN, UserRole.COMMERCIAL, UserRole.WAREHOUSE]))):
    image_bytes = product_service.get_product_image(product_id = product_id, db = db)
    return Response(content = image_bytes, media_type = "image/jpeg")

@router.get("/{product_id}/prices", response_model = ProductPrices, status_code = status.HTTP_200_OK)
def get_product_prices(product_id: int, currencies: str, db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.ADMIN, UserRole.WAREHOUSE, UserRole.COMMERCIAL]))):
    return product_service.get_product_prices(product_id = product_id, currencies = currencies, db = db)

@router.get("/{product_id}/movements", response_model = list[StockMovement], status_code = status.HTTP_200_OK)
def get_stock_movements(product_id: int, db: Session = Depends(get_db), current_user: User = Depends(RoleChecker([UserRole.ADMIN, UserRole.WAREHOUSE]))):
    return product_service.get_stock_movements(product_id = product_id, db = db)

    