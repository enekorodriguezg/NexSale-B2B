from functools import lru_cache, partial
import time
from concurrent.futures import ThreadPoolExecutor
import threading

from zeep import Client
from fastapi import HTTPException, status
from requests.exceptions import RequestException
from zeep.exceptions import Fault, TransportError
from zeep.transports import Transport

from server.schemas.vat_schema import VatCheckResult, VatBatchItem, VatBatchResult, VatStats

### --------------------------------------------------###

VIES_WSDL_URL = "https://ec.europa.eu/taxation_customs/vies/checkVatService.wsdl"
CONNECTION_TIMEOUT_SECONDS = 5
OPERATION_TIMEOUT_SECONDS = 5
MAX_WORKERS = 5
MAX_CONCURRENT_VIES_REQUESTS = 3
CACHE_TTL_SECONDS = 3600

_vies_semaphore = threading.BoundedSemaphore(MAX_CONCURRENT_VIES_REQUESTS)
_lock = threading.Lock()
_cache: dict[str, tuple[float, VatCheckResult]] = {}
_number_locks: dict[str, threading.Lock] = {}
_stats = {"vies_requests": 0, "cache_hits": 0, "active_requests": 0, "max_active_requests": 0}

### --------------------------------------------------###

@lru_cache
def _get_client() -> Client:
    transport = Transport(timeout = CONNECTION_TIMEOUT_SECONDS, operation_timeout = OPERATION_TIMEOUT_SECONDS)
    return Client(VIES_WSDL_URL, transport = transport)

def _clean(value: str | None) -> str | None:
    if value is None or value.strip() in ("", "---"):
        return None
    return value.strip()

def _check_one(vat: str, use_cache: bool) -> VatBatchItem:
    try:
        result = check_vat(country_code = vat[:2], vat_number = vat[2:], use_cache = use_cache)
        return VatBatchItem(vat = vat, result = result)

    except HTTPException as e:
        return VatBatchItem(vat = vat, error = e.detail)

def _query_vies(country_code: str, vat_number: str) -> VatCheckResult:
    with _vies_semaphore:
        with _lock:
            _stats["vies_requests"] += 1
            _stats["active_requests"] += 1
            _stats["max_active_requests"] = max(_stats["max_active_requests"], _stats["active_requests"])

        try:
            response = _get_client().service.checkVat(countryCode = country_code, vatNumber = vat_number)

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

        finally:
            with _lock:
                _stats["active_requests"] -= 1

    return VatCheckResult(
        country_code = response.countryCode,
        vat_number = response.vatNumber,
        valid = response.valid,
        name = _clean(response.name),
        address = _clean(response.address),
        request_date = response.requestDate
    )

def _get_cached(key: str) -> VatCheckResult | None:
    with _lock:
        entry = _cache.get(key)
        if entry is None or time.monotonic() - entry[0] > CACHE_TTL_SECONDS:
            return None
        _stats["cache_hits"] += 1
        return entry[1]

### --------------------------------------------------###

def check_vat_batch(vat_numbers: list[str], parallel: bool, use_cache: bool = True) -> VatBatchResult:
    check = partial(_check_one, use_cache = use_cache)
    start = time.perf_counter()

    if parallel:
        with ThreadPoolExecutor(max_workers = MAX_WORKERS) as executor:
            items = list(executor.map(check, vat_numbers))
    else:
        items = [check(vat) for vat in vat_numbers]

    elapsed = time.perf_counter() - start
    return VatBatchResult(
        mode = "parallel" if parallel else "sequential",
        workers = MAX_WORKERS if parallel else 1,
        elapsed_seconds = round(elapsed, 3),
        results = items
    )

def check_vat(country_code: str, vat_number: str, use_cache: bool = True) -> VatCheckResult:
    if not use_cache:
        return _query_vies(country_code = country_code, vat_number = vat_number)

    key = f"{country_code}{vat_number}"
    cached = _get_cached(key)
    if cached:
        return cached

    with _lock:
        number_lock = _number_locks.setdefault(key, threading.Lock())

    with number_lock:
        cached = _get_cached(key)
        if cached:
            return cached

        result = _query_vies(country_code = country_code, vat_number = vat_number)
        with _lock:
            _cache[key] = (time.monotonic(), result)
        return result



def get_stats() -> VatStats:
    with _lock:
        return VatStats(
            vies_requests = _stats["vies_requests"],
            cache_hits = _stats["cache_hits"],
            cached_numbers = len(_cache),
            active_requests = _stats["active_requests"],
            max_active_requests = _stats["max_active_requests"],
            max_concurrent_allowed = MAX_CONCURRENT_VIES_REQUESTS
        )
