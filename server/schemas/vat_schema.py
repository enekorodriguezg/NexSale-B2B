from datetime import date
import re

from pydantic import BaseModel, Field, field_validator

### --------------------------------------------------###

class VatCheckResult(BaseModel):
    country_code: str
    vat_number: str
    valid: bool
    name: str | None = None
    address: str | None = None
    request_date: date

class VatBatchRequest(BaseModel):
    vat_numbers: list[str] = Field(min_length = 3, max_length = 20)

    @field_validator("vat_numbers")
    @classmethod
    def normalize_vat_numbers(cls, values: list[str]) -> list[str]:
        normalized = [value.replace(" ", "").upper() for value in values]
        for vat in normalized:
            if not re.fullmatch(r"[A-Z]{2}[A-Z0-9]{2,14}", vat):
                raise ValueError(f"Invalid VAT number: {vat}. Use the country code + number, e.g. HR81793146560")
        return normalized

class VatBatchItem(BaseModel):
    vat: str
    result: VatCheckResult | None = None
    error: str | None = None

class VatBatchResult(BaseModel):
    mode: str
    workers: int
    elapsed_seconds: float
    results: list[VatBatchItem]

class VatStats(BaseModel):
    vies_requests: int
    cache_hits: int
    cached_numbers: int
    active_requests: int
    max_active_requests: int
    max_concurrent_allowed: int
