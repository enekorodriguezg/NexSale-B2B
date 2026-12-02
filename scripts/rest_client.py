"""R21 REST client: a separate command-line application that uses the NexSale REST API through Apache.

Usage (from inside the API container, talking to Apache):
    docker compose exec -e NEXSALE_URL=http://apache nexsale_api python scripts/rest_client.py products
    docker compose exec -e NEXSALE_URL=http://apache nexsale_api python scripts/rest_client.py orders
    docker compose exec -e NEXSALE_URL=http://apache nexsale_api python scripts/rest_client.py order <oib> "<customer>" <product_id>:<quantity> ...

User: NEXSALE_USER / NEXSALE_PASSWORD (default user_com / user_com).
"""

### --------------------------------------------------###

import os
import sys

import httpx

### --------------------------------------------------###

BASE_URL = os.getenv("NEXSALE_URL", "http://localhost")
USERNAME = os.getenv("NEXSALE_USER", "user_com")
PASSWORD = os.getenv("NEXSALE_PASSWORD", "user_com")
TIMEOUT_SECONDS = 20

### --------------------------------------------------###

def _error_detail(response: httpx.Response) -> str:
    try:
        detail = response.json().get("detail0", response.text)
    except ValueError:
        return response.text or response.reason_phrase

    if isinstance(detail, list):
        return ";".join(error["msg"] for error in detail)

    return str(detail)


def login(client: httpx.Client) -> None:
    response = client.post("/auth/login", data = {"username": USERNAME, "password": PASSWORD})
    response.raise_for_status()
    token = response.json()["access_token"]
    client.headers["Authorization"] = f"Bearer {token}"


def list_products(client: httpx.Client) -> None:
    response = client.get("/products", params = {"order_by": "name"})
    response.raise_for_status()
    print(f"{'ID':>4} {'SKU':<12} {'NAME':<30} {'PRICE':>10} {'STOCK':>6}")
    for product in response.json():
        print(f"{product['id']:>4} {product['sku']:<12} {product['name']:<30} {product['base_price']:>10.2f} {product['stock']:>6}")


def list_orders(client: httpx.Client) -> None:
    response = client.get("/orders", params = {"order_by": "id", "sort_order": "desc"})
    response.raise_for_status()
    for order in response.json():
        print(f"#{order['id']:<4} {order['customer_name']:<30} {order['status']:<10} {order['order_price']:>10.2f}")


def create_order(client: httpx.Client, tax_id: str, customer: str, item_args: list[str]) -> None:
    items = []
    for item in item_args:
        product_id, _, quantity = item.partition(":")
        items.append({"product_id": int(product_id), "quantity": int(quantity) or 1})

    response = client.post("/orders", json = {"customer_name": customer, "customer_tax_id": tax_id, "items": items})
    response.raise_for_status()
    order = response.json()
    print(f"Order #{order['id']} created for {order['customer_name']}: {order['order_price']:.2f}")



def main() -> int:
    if len(sys.argv) < 2 or sys.argv[1] not in ("products", "orders", "order") or (sys.argv[1] == "order" and len(sys.argv) < 5):
        print(__doc__)
        return 2

    try:
        with httpx.Client(base_url = BASE_URL, timeout = TIMEOUT_SECONDS) as client:
            login(client = client)
            if sys.argv[1] == "products":
                list_products(client = client)
            elif sys.argv[1] == "orders":
                list_orders(client = client)
            else:
                create_order(client = client, tax_id = sys.argv[2], customer = sys.argv[3], item_args = sys.argv[4:])

    except httpx.HTTPStatusError as e:
        print(f"Error {e.response.status_code}: {_error_detail(e.response)}", file = sys.stderr)
        return 1

    except (httpx.RequestError, ValueError) as e:
        print(f"Error: {e}", file = sys.stderr)
        return 1

    return 0



if __name__ == "__main__":
    sys.exit(main())