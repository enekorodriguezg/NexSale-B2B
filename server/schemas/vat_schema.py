from datetime import date

from pydantic import BaseModel

### --------------------------------------------------###

class VatCheckResult(BaseModel):
    country_code: str
    vat_number: str
    valid: bool
    name: str | None = None
    address: str | None = None
    request_date: date