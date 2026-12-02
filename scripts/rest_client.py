"""R21 REST client: a separate command-line application that uses the NexSale REST API through Apache.

Usage (from inside the API container, talking to Apache):
    docker compose exec -e NEXSALE_URL=http://apache nexsale_api python scripts/rest_client.py products

User: NEXSALE_USER / NEXSALE_PASSWORD (default user_com / user_com).
"""

### --------------------------------------------------###

import os
import sys

import httpx

### --------------------------------------------------###

BASE_URL = os.getenv("NEXSALE_URL", "https://localhost")
USERNAME = os.getenv("NEXSALE_USER", "user_com")
PASSWORD = os.getenv("NEXSALE_PASSWORD", "user_com")
TIMEOUT_SECONDS = 20

### --------------------------------------------------###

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


def main() -> int:
    if len(sys.argv) < 2 or sys.argv[1] != "products":
        print(__doc__)
        return 2

    with httpx.Client(base_url = BASE_URL, timeout = TIMEOUT_SECONDS) as client:
        login(client = client)
        list_products(client = client)

    return 0


if __name__ == "__main__":
    sys.exit(main())