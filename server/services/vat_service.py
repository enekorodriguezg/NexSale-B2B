from functools import lru_cache

from zeep import Client
from fastapi import HTTPException, status
from requests.exceptions import RequestException
from zeep.exceptions import Fault, TransportError
from zeep.transports import Transport

from server.schemas.vat_schema import VatCheckResult

### --------------------------------------------------###

VIES_WSDL_URL = "https://ec.europa.eu/taxation_customs/vies/checkVatService.wsdl"
CONNECTION_TIMEOUT_SECONDS = 5
OPERATION_TIMEOUT_SECONDS = 5

### --------------------------------------------------###

@lru_cache
def _get_client() -> Client:
    transport = Transport(timeout = CONNECTION_TIMEOUT_SECONDS, operation_timeout = OPERATION_TIMEOUT_SECONDS)
    return Client(VIES_WSDL_URL, transport = transport)


def _clean(value: str | None) -> str | None:
    if value is None or value.strip() in ("", "---"):
        return None
    return value.strip()

def check_vat(country_code: str, vat_number: str) -> VatCheckResult:
    try:
        client = _get_client()
        response = client.service.checkVat(countryCode = country_code, vatNumber = vat_number)

    except Fault as e:
        if e.message == "INVALID_INPUT":
            raise HTTPException(
                status_code = status.HTTP_400_BAD_REQUEST,
                detail = f"VIES rejected the VAT number format: {country_code}{vat_number}"
            ) from e

        raise HTTPException(
            status_code = status.HTTP_503_SERVICE_UNAVAILABLE,
            detail = f"The VAT validation service is not available right now ({e.message})"
        ) from e

    except (RequestException, TransportError) as e:
        raise HTTPException(
            status_code = status.HTTP_503_SERVICE_UNAVAILABLE,
            detail = "The VAT validation service is not available right now"
        ) from e


    return VatCheckResult(
        country_code = response.countryCode,
        vat_number = response.vatNumber,
        valid = response.valid,
        name = _clean(response.name),
        address = _clean(response.address),
        request_date = response.requestDate
    )


