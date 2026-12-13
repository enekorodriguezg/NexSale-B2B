from fastapi import APIRouter, status, Depends, Path

from server.schemas.vat_schema import VatCheckResult, VatBatchResult, VatBatchRequest, VatStats
from server.models import User
from server.api.deps import admin_or_commercial
from server.services import vat_service

### --------------------------------------------------###

router = APIRouter(prefix = "/vat", tags = ["VAT"])

### --------------------------------------------------###

@router.get("/{country_code}/{vat_number}", response_model = VatCheckResult, status_code = status.HTTP_200_OK)
def check_vat(country_code: str = Path(pattern = r"^[A-Za-z]{2}$"),
    vat_number: str = Path(pattern = r"^[A-Za-z0-9]{2,14}$"),
    use_cache: bool = True,
    current_user: User = Depends(admin_or_commercial)):
    return vat_service.check_vat(country_code = country_code.upper(), vat_number = vat_number, use_cache = use_cache)

@router.post("/batch", response_model = VatBatchResult, status_code = status.HTTP_200_OK)
def check_vat_batch(request: VatBatchRequest,
    parallel: bool = True,
    use_cache: bool = True,
    current_user: User = Depends(admin_or_commercial)
):
    return vat_service.check_vat_batch(vat_numbers = request.vat_numbers, parallel = parallel, use_cache = use_cache)

@router.get("/stats", response_model = VatStats, status_code = status.HTTP_200_OK)
def get_vat_stats(current_user: User = Depends(admin_or_commercial)):
    return vat_service.get_stats()
