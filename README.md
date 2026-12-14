# NexSale-B2B

**English** · [Español](README.es.md)

Transactional backend for managing B2B orders and sales. A REST API built with **FastAPI** that handles users with different roles, a product catalogue with stock control, customer orders with a status workflow and invoice generation. The service runs **inside Apache httpd** through the **mod_wsgi** module, and everything is deployed with **Docker Compose**.

Developed for the *Advanced Programming Techniques* course at the Zagreb University of Applied Sciences (TVZ).

## Features

- **JWT authentication** (OAuth2 password flow) with 8-hour sessions.
- **Role-based access control** with three roles:
  | Role | Permissions |
  |---|---|
  | `admin` | Everything, including users, settings and deleting orders |
  | `commercial` | Browse the catalogue, create orders and manage **their own** orders |
  | `warehouse` | Manage products, stock and product images |
- **User management** (admin): create, edit, delete and **deactivate** users. Deactivated users cannot log in and their open sessions stop working immediately. Admins cannot delete, deactivate or change the role of their own account.
- **Product catalogue**: full CRUD, sorting, filtering by category, a computed stock status and product images stored as a BLOB (`MEDIUMBLOB`, up to 16 MB).
- **Orders**:
  - Several line items per order, with stock checks and stock reduction inside a single transaction.
  - Status workflow `pending → shipped → completed`, or `cancelled`. Completed and cancelled orders are final.
  - Cancelling or deleting an open order returns its stock.
  - Sorting and filtering by customer name.
  - Customer tax ID validation (Croatian OIB).
- **Invoices**: any order can be downloaded as a **PDF** or **RTF** invoice (customer data + line items with their products). Every invoice is **digitally signed** (RSA-PSS + SHA-256); the signature is sent in the `X-Signature` response header and can be checked with `/security/verify`.
- **Concurrency safety**: stock rows are locked with `SELECT … FOR UPDATE` in a fixed order to avoid overselling and deadlocks.
- **Supplier directory (JSON file)** and **carrier list (XML file)**: data that does not live in MySQL. Each file supports adding, reading, editing and deleting records. Suppliers can be filtered by category.
- **Stock movements log** in a custom binary file (`data/stock_movements.bin`): a header with a format identifier (`NXSM`) and version, then fixed-size records, written after every stock change.
- **EU VAT number check**: SOAP client for the European Commission VIES service.
  - A **batch endpoint** checks several numbers in parallel with a **thread pool** and returns the elapsed time; the same batch can run on a single thread to compare both times.
  - A **semaphore** limits the simultaneous requests to VIES (counting all users), because VIES rejects clients that send too many concurrent requests.
  - Results are kept in a shared in-memory **cache** protected by a **mutex**, with one lock per VAT number so the same number is never queried twice at the same time. `GET /vat/stats` shows the requests, cache hits and the maximum number of simultaneous requests.
- **Prices in other currencies**: `GET /products/{id}/prices` converts a product price with the official ECB exchange rates, fetched from the public [Frankfurter](https://frankfurter.dev) REST API.
- **Application settings in an INI file** (`config/settings.ini`): company name and currency for invoices and the low-stock threshold. The admin can read and change them at runtime.
- **Backups with two executables**: `nexsale-maintenance` (process A) starts `nexsale-backup` (process B), which packs the JSON, XML and INI files into a `.tar.gz`, and reports the result from B's exit code. The admin can also start the backup from the API (`POST /backups`).
- **Warehouse terminal over TCP and UDP**: separate server and client executables to ask for the stock of a product; over TCP the client can also download the binary stock log as a stream.
- **Command-line REST client** (`scripts/rest_client.py`) that lists products and orders, creates orders and compares the parallel and sequential VAT checks, always through Apache.
- **Security**:
  - Passwords hashed with SHA-256, a **variable salt derived from a rule** (from the immutable user ID, never stored) and a **random pepper** from a 52-value range that is never stored either: at login, every possible pepper is tried, always the full range so the login time is constant.
  - The customer tax ID is **encrypted at rest with AES-256-GCM**, transparently, through a custom SQLAlchemy column type.
  - **RSA-2048 (OAEP) secure inbox**: the API publishes its public key so clients can send encrypted data that only the server can read.
  - **Digital signatures** (RSA-PSS): invoices are signed with the server private key, and anyone with a session can verify their authorship and integrity.
- **Web portal**: HTML/CSS/JavaScript frontend served by Apache, in English, Croatian and Spanish. *The frontend was generated with AI assistance.*
- **Interactive API docs** generated by FastAPI at `/docs` and `/redoc`.

## Tech stack

| Layer | Technology |
|---|---|
| API | Python 3.11, FastAPI, Pydantic |
| Web server | Apache httpd 2.4 + **mod_wsgi** (the service runs inside Apache), a2wsgi (ASGI → WSGI adapter) |
| Persistence | SQLAlchemy 2, MySQL 8 (PyMySQL) |
| Security | PyJWT, `hashlib` (SHA-256 + rule-based salt + pepper), `cryptography` (AES-256-GCM, RSA-OAEP, RSA-PSS) |
| Reports | fpdf2 (PDF), RTF |
| Configuration and files | python-dotenv (`.env`), `configparser` (INI), `json`, `xml.etree.ElementTree`, `struct` (binary) |
| Remote services | zeep (SOAP), httpx (REST) |
| Concurrency, processes and sockets | `threading` (Lock, BoundedSemaphore), `concurrent.futures` (thread pool), `subprocess`, `socketserver` (TCP and UDP) |
| Executables | PyInstaller (standalone Linux executables) |
| Infrastructure | Docker, Docker Compose |

## Architecture

```text
            ┌─────────────────────────── Docker (nexsale_net) ───────────────────────────┐
 Browser ──►│  Apache :80 (container nexsale_apache)                                     │
 REST       │   ├── /, /js, /css ............ frontend (static files)                    │
 client  ──►│   └── /auth, /products, ... ──► mod_wsgi daemon process "nexsale-api"      │
            │                                 (1 process, 15 threads: the FastAPI app)   │
            │                                          │                                 │
            │                                          ▼                                 │
            │                                    MySQL :3306 (container nexsale_mysql)   │
            └────────────────────────────────────────────────────────────────────────────┘

 Executables on the host (dist/):
   nexsale-maintenance ──starts──► nexsale-backup            (reads its exit code)
   nexsale-tcp-client  ◄──TCP──►  nexsale-tcp-server ──► MySQL (published port)
   nexsale-udp-client  ◄──UDP──►  nexsale-udp-server ──► MySQL (published port)
```

The code is organised in layers (router → service → model):

```text
server/
├── main.py          Entry point and router registration
├── routers/         HTTP endpoints (auth, users, products, orders, suppliers, carriers, settings, security, backups, vat)
├── services/        Business logic (orders, stock, users, reports, JSON/XML/binary files, settings, security, VIES, exchange rates)
├── schemas/         Pydantic validation and response models
├── models.py        SQLAlchemy ORM models (+ encrypted column type)
├── constants.py     User roles, order statuses and stock movement types
├── api/deps.py      Dependencies: current user and the reusable role checks
└── core/            Configuration and security
    ├── config.py        Environment variables and key validation
    ├── security.py      Password hashing and JWT
    ├── crypto.py        AES-256-GCM encryption
    ├── rsa_crypto.py    RSA keys, OAEP encryption and PSS signatures
    └── app_settings.py  INI settings
apache/              Apache + mod_wsgi image, virtual host and WSGI entry point (nexsale.wsgi)
frontend/            Static web portal
scripts/             Seeding, RSA keys, backup programs, TCP/UDP servers and clients, REST client
build.sh             Builds the standalone executables into dist/
config/              Runtime settings file (generated, not versioned)
data/                suppliers.json, carriers.xml and stock_movements.bin (generated, not versioned)
backups/             Backup archives (generated, not versioned)
keys/                RSA key pair (generated, never versioned)
```

## Getting started

**Requirements:** Linux, Docker with Docker Compose, and Python 3 with `venv` (for the clients and the executables).

1. Clone the repository:
```bash
git clone https://github.com/enekorodriguezg/NexSale-B2B.git
cd NexSale-B2B
```

2. Create the environment file and fill in every value:
```bash
cp .env.example .env
```

   | Variable | Description |
   |---|---|
   | `MYSQL_ROOT_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | MySQL credentials |
   | `MYSQL_PORT` | Port where MySQL is published on your computer (the TCP/UDP server executables use it) |
   | `SECRET_KEY` | Key used to sign JWTs (at least 32 characters) |
   | `AES_KEY` | 32-byte AES key in Base64. **The API will not start without it.** |
   | `APP_UID` | Optional: your Linux user ID (`id -u`) if it is not 1000. The service inside Apache runs with this ID, so the files it writes belong to you |
   | `RSA_KEYS_DIR`, `SETTINGS_FILE_PATH`, `DATA_DIR`, `BACKUPS_DIR` | Optional: custom locations for the RSA keys, the INI file, the data files and the backups |

   The comments in `.env.example` show how to generate each key, for example:

```bash
python3 -c "import os, base64; print(base64.b64encode(os.urandom(32)).decode())"
```

3. Create the local Python environment (used by the clients, the key generator and the executables):
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-build.txt
```

4. Generate the RSA key pair (only once). The script refuses to overwrite existing keys:
```bash
python scripts/generate_rsa_keys.py
```

5. Build and start the services:
```bash
docker compose up -d --build
```

6. Open:
   - Web portal: <http://localhost>
   - API docs: <http://localhost/docs>

On the first request the service creates the tables, creates `config/settings.ini` with default values if it does not exist, and seeds three demo users (`admin`, `user_com`, `user_ware`) defined in `scripts/seed_users.py`. **They are for local development only**: change their credentials before deploying anywhere else.

> **Permissions:** the service inside Apache does not run as root. If `config/`, `keys/`, `data/` or `backups/` were created by an older version as root, give them back to your user once: `sudo chown -R $USER config keys data backups`.

> **Schema changes:** tables are created with `create_all`, which does not alter existing tables. After a model change, recreate the database with `docker compose down -v` (this deletes all data).

### Executables

The backup programs and the TCP/UDP servers and clients are built as standalone Linux executables with PyInstaller:

```bash
source .venv/bin/activate
./build.sh                       # creates dist/ with the 6 executables
```

Run them from the project folder, with Docker running:

```bash
# Backups: A starts B and reports its exit code
./dist/nexsale-maintenance backup
./dist/nexsale-maintenance list

# TCP warehouse terminal (server and client in two terminals)
MYSQL_HOST=127.0.0.1 ./dist/nexsale-tcp-server
./dist/nexsale-tcp-client stock LAP-001
./dist/nexsale-tcp-client log stock_movements_copy.bin

# UDP stock query (server and client in two terminals)
MYSQL_HOST=127.0.0.1 ./dist/nexsale-udp-server
./dist/nexsale-udp-client LAP-001
```

The servers read the database settings from `.env`; `MYSQL_HOST=127.0.0.1` replaces the Docker host name `db`, which only exists inside Docker.

### Terminal clients

```bash
source .venv/bin/activate

# REST client, through Apache (user: NEXSALE_USER / NEXSALE_PASSWORD, default user_com)
python scripts/rest_client.py products
python scripts/rest_client.py order 81793146560 "Customer d.o.o." 1:2
python scripts/rest_client.py compare HR81793146560 IE6388047V HR12345678903

# RSA secure inbox: encrypts a message with the public key; only the server can decrypt it
python scripts/send_secure_message.py "HR1210010051863000160"
```

## API overview

| Method | Endpoint | Roles |
|---|---|---|
| `POST` | `/auth/login` | public |
| `GET` | `/auth/me` | any authenticated user |
| `GET` / `POST` | `/users` | admin |
| `PUT` / `DELETE` | `/users/{id}` | admin |
| `GET` | `/products?order_by=&sort_order=&category=` | all |
| `POST` | `/products` | admin, warehouse |
| `PUT` / `DELETE` | `/products/{id}` | admin, warehouse |
| `PUT` / `GET` | `/products/{id}/image` | admin, warehouse / all |
| `GET` | `/products/{id}/prices?currencies=USD,GBP` | all |
| `GET` | `/products/{id}/movements` | admin, warehouse |
| `GET` | `/orders?order_by=&sort_order=&customer=` | all (commercials only see their own) |
| `POST` | `/orders` | admin, commercial |
| `PUT` | `/orders/{id}` | admin, commercial (own orders) |
| `DELETE` | `/orders/{id}` | admin |
| `GET` | `/orders/{id}/report?format=pdf\|rtf` | all (commercial: only their own orders) |
| `GET` / `POST` | `/suppliers?category=` | admin, warehouse |
| `PUT` / `DELETE` | `/suppliers/{code}` | admin, warehouse |
| `GET` | `/carriers` | all |
| `POST` | `/carriers` | admin, warehouse |
| `PUT` / `DELETE` | `/carriers/{code}` | admin, warehouse |
| `GET` / `PUT` | `/settings` | admin |
| `GET` | `/security/public-key` | public |
| `POST` | `/security/decrypt` | admin |
| `POST` | `/security/verify` (multipart: `file`, `signature`) | any authenticated user |
| `POST` | `/backups` | admin |
| `GET` | `/vat/{country}/{number}?use_cache=true\|false` | admin, commercial |
| `POST` | `/vat/batch?parallel=true\|false&use_cache=true\|false` | admin, commercial |
| `GET` | `/vat/stats` | admin, commercial |
| `GET` | `/health` | public |

## Possible improvements

- Unicode font for PDF invoices
- Automated tests
- Database migrations (Alembic)

## Author

**Eneko Rodríguez** · [GitHub](https://github.com/enekorodriguezg)

## AI usage declaration

I used **Claude** (Anthropic) as an AI assistant during the development of this project:

- **Design and guidance:** planning the features against the course requirements, designing the application and explaining the concepts and technologies involved.
- **Code:** step-by-step code proposals, which I reviewed, adapted, integrated and tested myself, and reviews of my code to find bugs.
- **Refactoring:** the final clean-up and formatting of the source files (partly with Claude Code).
- **Documentation:** these README files.
- **Web frontend** (`frontend/`): generated with AI. It is not claimed as my own work for any of the course features.

I have integrated and tested every feature myself and I can explain its code.
