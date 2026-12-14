# NexSale-B2B

[English](README.md) · **Español**

Backend transaccional para la gestión de pedidos y ventas entre empresas (B2B). Es una API REST construida con **FastAPI** que gestiona usuarios con distintos roles, un catálogo de productos con control de stock, pedidos de clientes con flujo de estados y generación de facturas. El servicio se ejecuta **dentro de Apache httpd** mediante el módulo **mod_wsgi**, y todo se despliega con **Docker Compose**.

Desarrollado para la asignatura *Advanced Programming Techniques* (Técnicas Avanzadas de Programación) de la Universidad de Ciencias Aplicadas de Zagreb (TVZ).

## Funcionalidades

- **Autenticación con JWT** (flujo OAuth2 por contraseña) con sesiones de 8 horas.
- **Control de acceso por roles**, con tres roles:

  | Rol | Permisos |
  |---|---|
  | `admin` | Todo, incluidos usuarios, ajustes y eliminar pedidos |
  | `commercial` | Consultar el catálogo, crear pedidos y gestionar **sus propios** pedidos |
  | `warehouse` | Gestionar productos, stock e imágenes de producto |

- **Gestión de usuarios** (admin): alta, edición, borrado y **desactivación** de usuarios. Un usuario desactivado no puede iniciar sesión, y sus sesiones abiertas dejan de funcionar al momento. Un admin no puede borrar, desactivar ni cambiar el rol de su propia cuenta.
- **Catálogo de productos**: CRUD completo, ordenación, filtrado por categoría, estado de stock calculado e imágenes guardadas como BLOB (`MEDIUMBLOB`, hasta 16 MB).
- **Pedidos**:
  - Varias líneas por pedido, con comprobación y descuento de stock dentro de una única transacción.
  - Flujo de estados `pending → shipped → completed`, o `cancelled`. Los pedidos completados y cancelados son estados finales.
  - Cancelar o borrar un pedido abierto devuelve su stock.
  - Ordenación y filtrado por nombre de cliente.
  - Validación del identificador fiscal del cliente (OIB croata).
- **Facturas**: cualquier pedido se puede descargar como factura en **PDF** o **RTF** (datos del cliente + líneas con sus productos). Todas las facturas van **firmadas digitalmente** (RSA-PSS + SHA-256); la firma se envía en la cabecera `X-Signature` de la respuesta y se puede comprobar con `/security/verify`.
- **Concurrencia segura**: las filas de stock se bloquean con `SELECT … FOR UPDATE` en un orden fijo, para evitar la sobreventa y los interbloqueos.
- **Directorio de proveedores (archivo JSON)** y **lista de transportistas (archivo XML)**: datos que no están en MySQL. Cada archivo permite añadir, leer, editar y borrar registros. Los proveedores se pueden filtrar por categoría.
- **Registro de movimientos de stock** en un fichero binario propio (`data/stock_movements.bin`): una cabecera con identificador de formato (`NXSM`) y versión, seguida de registros de tamaño fijo, escritos tras cada cambio de stock.
- **Comprobación de NIF-IVA europeo**: cliente SOAP del servicio VIES de la Comisión Europea.
  - Un **endpoint por lotes** comprueba varios números en paralelo con un **thread pool** y devuelve el tiempo empleado; el mismo lote se puede ejecutar con un solo hilo para comparar los dos tiempos.
  - Un **semáforo** limita las consultas simultáneas a VIES (contando todos los usuarios), porque VIES rechaza a los clientes que hacen demasiadas consultas a la vez.
  - Los resultados se guardan en una **caché** compartida en memoria, protegida por un **mutex** y con un lock por número, para que el mismo número nunca se consulte dos veces a la vez. `GET /vat/stats` muestra las consultas, los aciertos de caché y el máximo de consultas simultáneas.
- **Precios en otras monedas**: `GET /products/{id}/prices` convierte el precio de un producto con los tipos de cambio oficiales del BCE, obtenidos de la API REST pública [Frankfurter](https://frankfurter.dev).
- **Ajustes de la aplicación en un archivo INI** (`config/settings.ini`): nombre de la empresa y moneda de las facturas, y el umbral de stock bajo. El admin puede consultarlos y cambiarlos en caliente.
- **Copias de seguridad con dos ejecutables**: `nexsale-maintenance` (proceso A) lanza `nexsale-backup` (proceso B), que empaqueta los archivos JSON, XML e INI en un `.tar.gz`, e informa del resultado a partir del código de salida de B. El admin también puede lanzar la copia desde la API (`POST /backups`).
- **Terminal de almacén por TCP y UDP**: ejecutables servidor y cliente separados para consultar el stock de un producto; por TCP el cliente también puede descargar el registro binario de stock como stream.
- **Cliente REST de terminal** (`scripts/rest_client.py`) que lista productos y pedidos, crea pedidos y compara la comprobación de NIF-IVA en paralelo y en secuencial, siempre a través de Apache.
- **Seguridad**:
  - Contraseñas con hash SHA-256, **sal variable derivada por una regla** (a partir del ID del usuario, inmutable, y sin guardarse) y un ***pepper* aleatorio** entre 52 valores que tampoco se guarda: en el login se prueban todos los valores posibles, siempre el rango completo para que el tiempo sea constante.
  - El identificador fiscal del cliente se guarda **cifrado con AES-256-GCM**, de forma transparente, mediante un tipo de columna propio de SQLAlchemy.
  - **Buzón seguro con RSA-2048 (OAEP)**: la API publica su clave pública para que los clientes envíen datos cifrados que solo el servidor puede leer.
  - **Firma digital** (RSA-PSS): las facturas se firman con la clave privada del servidor, y cualquier usuario con sesión puede verificar su autoría e integridad.
- **Portal web**: frontend HTML/CSS/JavaScript servido por Apache, en inglés, croata y español. *El frontend se ha generado con ayuda de IA.*
- **Documentación interactiva de la API** generada por FastAPI en `/docs` y `/redoc`.

## Tecnologías

| Capa | Tecnología |
|---|---|
| API | Python 3.11, FastAPI, Pydantic |
| Servidor web | Apache httpd 2.4 + **mod_wsgi** (el servicio se ejecuta dentro de Apache), a2wsgi (adaptador ASGI → WSGI) |
| Persistencia | SQLAlchemy 2, MySQL 8 (PyMySQL) |
| Seguridad | PyJWT, `hashlib` (SHA-256 + sal por regla + *pepper*), `cryptography` (AES-256-GCM, RSA-OAEP, RSA-PSS) |
| Informes | fpdf2 (PDF), RTF |
| Configuración y archivos | python-dotenv (`.env`), `configparser` (INI), `json`, `xml.etree.ElementTree`, `struct` (binario) |
| Servicios remotos | zeep (SOAP), httpx (REST) |
| Concurrencia, procesos y sockets | `threading` (Lock, BoundedSemaphore), `concurrent.futures` (thread pool), `subprocess`, `socketserver` (TCP y UDP) |
| Ejecutables | PyInstaller (ejecutables independientes de Linux) |
| Infraestructura | Docker, Docker Compose |

## Arquitectura

```text
             ┌─────────────────────────── Docker (nexsale_net) ───────────────────────────┐
 Navegador ─►│  Apache :80 (contenedor nexsale_apache)                                    │
 Cliente     │   ├── /, /js, /css ............ frontend (archivos estáticos)               │
 REST ──────►│   └── /auth, /products, ... ──► proceso daemon de mod_wsgi "nexsale-api"   │
             │                                 (1 proceso, 15 hilos: la app FastAPI)      │
             │                                          │                                 │
             │                                          ▼                                 │
             │                                    MySQL :3306 (contenedor nexsale_mysql)  │
             └────────────────────────────────────────────────────────────────────────────┘

 Ejecutables en el equipo (dist/):
   nexsale-maintenance ──lanza──► nexsale-backup             (lee su código de salida)
   nexsale-tcp-client  ◄──TCP──►  nexsale-tcp-server ──► MySQL (puerto publicado)
   nexsale-udp-client  ◄──UDP──►  nexsale-udp-server ──► MySQL (puerto publicado)
```

El código está organizado por capas (router → servicio → modelo):

```text
server/
├── main.py          Punto de entrada y registro de los routers
├── routers/         Endpoints HTTP (auth, users, products, orders, suppliers, carriers, settings, security, backups, vat)
├── services/        Lógica de negocio (pedidos, stock, usuarios, informes, archivos JSON/XML/binario, ajustes, seguridad, VIES, tipos de cambio)
├── schemas/         Modelos Pydantic de validación y respuesta
├── models.py        Modelos ORM de SQLAlchemy (+ tipo de columna cifrada)
├── constants.py     Roles de usuario, estados de pedido y tipos de movimiento de stock
├── api/deps.py      Dependencias: usuario actual y comprobaciones de rol reutilizables
└── core/            Configuración y seguridad
    ├── config.py        Variables de entorno y validación de claves
    ├── security.py      Hash de contraseñas y JWT
    ├── crypto.py        Cifrado AES-256-GCM
    ├── rsa_crypto.py    Claves RSA, cifrado OAEP y firmas PSS
    └── app_settings.py  Ajustes INI
apache/              Imagen de Apache + mod_wsgi, virtual host y punto de entrada WSGI (nexsale.wsgi)
frontend/            Portal web estático
scripts/             Carga inicial, claves RSA, programas de copia, servidores y clientes TCP/UDP, cliente REST
build.sh             Construye los ejecutables independientes en dist/
config/              Archivo de ajustes (se genera, no se versiona)
data/                suppliers.json, carriers.xml y stock_movements.bin (se generan, no se versionan)
backups/             Copias de seguridad (se generan, no se versionan)
keys/                Par de claves RSA (se genera, nunca se versiona)
```

## Puesta en marcha

**Requisitos:** Linux, Docker con Docker Compose, y Python 3 con `venv` (para los clientes y los ejecutables).

1. Clona el repositorio:
```bash
git clone https://github.com/enekorodriguezg/NexSale-B2B.git
cd NexSale-B2B
```

2. Crea el archivo de entorno y rellena todos los valores:
```bash
cp .env.example .env
```

   | Variable | Descripción |
   |---|---|
   | `MYSQL_ROOT_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | Credenciales de MySQL |
   | `MYSQL_PORT` | Puerto en el que se publica MySQL en tu equipo (lo usan los ejecutables de los servidores TCP/UDP) |
   | `SECRET_KEY` | Clave para firmar los JWT (al menos 32 caracteres) |
   | `AES_KEY` | Clave AES de 32 bytes en Base64. **Sin ella la API no arranca.** |
   | `APP_UID` | Opcional: tu ID de usuario de Linux (`id -u`) si no es 1000. El servicio dentro de Apache se ejecuta con ese ID, así que los archivos que escribe son tuyos |
   | `RSA_KEYS_DIR`, `SETTINGS_FILE_PATH`, `DATA_DIR`, `BACKUPS_DIR` | Opcionales: ubicación de las claves RSA, del archivo INI, de los archivos de datos y de las copias de seguridad |

   Los comentarios de `.env.example` explican cómo generar cada clave, por ejemplo:

```bash
python3 -c "import os, base64; print(base64.b64encode(os.urandom(32)).decode())"
```

3. Crea el entorno de Python local (lo usan los clientes, el generador de claves y los ejecutables):
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-build.txt
```

4. Genera el par de claves RSA (solo una vez). El script se niega a sobrescribir claves existentes:
```bash
python scripts/generate_rsa_keys.py
```

5. Construye y arranca los servicios:
```bash
docker compose up -d --build
```

6. Abre:
   - Portal web: <http://localhost>
   - Documentación de la API: <http://localhost/docs>

Con la primera petición, el servicio crea las tablas, crea `config/settings.ini` con valores por defecto si no existe y carga tres usuarios de prueba (`admin`, `user_com`, `user_ware`) definidos en `scripts/seed_users.py`. **Son solo para desarrollo local**: cambia sus credenciales antes de desplegarlo en cualquier otro sitio.

> **Permisos:** el servicio dentro de Apache no se ejecuta como root. Si `config/`, `keys/`, `data/` o `backups/` los creó una versión anterior como root, devuélvelos a tu usuario una vez: `sudo chown -R $USER config keys data backups`.

> **Cambios en el esquema:** las tablas se crean con `create_all`, que no modifica tablas existentes. Tras cambiar un modelo, vuelve a crear la base de datos con `docker compose down -v` (borra todos los datos).

### Ejecutables

Los programas de copia de seguridad y los servidores y clientes TCP/UDP se construyen como ejecutables independientes de Linux con PyInstaller:

```bash
source .venv/bin/activate
./build.sh                       # crea dist/ con los 6 ejecutables
```

Se ejecutan desde la carpeta del proyecto, con Docker en marcha:

```bash
# Copias de seguridad: A lanza a B e informa de su código de salida
./dist/nexsale-maintenance backup
./dist/nexsale-maintenance list

# Terminal de almacén por TCP (servidor y cliente en dos terminales)
MYSQL_HOST=127.0.0.1 ./dist/nexsale-tcp-server
./dist/nexsale-tcp-client stock LAP-001
./dist/nexsale-tcp-client log copia_movimientos.bin

# Consulta de stock por UDP (servidor y cliente en dos terminales)
MYSQL_HOST=127.0.0.1 ./dist/nexsale-udp-server
./dist/nexsale-udp-client LAP-001
```

Los servidores leen la configuración de la base de datos del `.env`; `MYSQL_HOST=127.0.0.1` sustituye al nombre `db`, que solo existe dentro de Docker.

### Clientes de terminal

```bash
source .venv/bin/activate

# Cliente REST, a través de Apache (usuario: NEXSALE_USER / NEXSALE_PASSWORD, por defecto user_com)
python scripts/rest_client.py products
python scripts/rest_client.py order 81793146560 "Cliente d.o.o." 1:2
python scripts/rest_client.py compare HR81793146560 IE6388047V HR12345678903

# Buzón seguro RSA: cifra un mensaje con la clave pública; solo el servidor puede descifrarlo
python scripts/send_secure_message.py "HR1210010051863000160"
```

## Resumen de la API

| Método | Endpoint | Roles |
|---|---|---|
| `POST` | `/auth/login` | público |
| `GET` | `/auth/me` | cualquier usuario autenticado |
| `GET` / `POST` | `/users` | admin |
| `PUT` / `DELETE` | `/users/{id}` | admin |
| `GET` | `/products?order_by=&sort_order=&category=` | todos |
| `POST` | `/products` | admin, warehouse |
| `PUT` / `DELETE` | `/products/{id}` | admin, warehouse |
| `PUT` / `GET` | `/products/{id}/image` | admin, warehouse / todos |
| `GET` | `/products/{id}/prices?currencies=USD,GBP` | todos |
| `GET` | `/products/{id}/movements` | admin, warehouse |
| `GET` | `/orders?order_by=&sort_order=&customer=` | todos (commercial solo ve los suyos) |
| `POST` | `/orders` | admin, commercial |
| `PUT` | `/orders/{id}` | admin, commercial (sus pedidos) |
| `DELETE` | `/orders/{id}` | admin |
| `GET` | `/orders/{id}/report?format=pdf\|rtf` | todos (commercial: solo sus pedidos) |
| `GET` / `POST` | `/suppliers?category=` | admin, warehouse |
| `PUT` / `DELETE` | `/suppliers/{code}` | admin, warehouse |
| `GET` | `/carriers` | todos |
| `POST` | `/carriers` | admin, warehouse |
| `PUT` / `DELETE` | `/carriers/{code}` | admin, warehouse |
| `GET` / `PUT` | `/settings` | admin |
| `GET` | `/security/public-key` | público |
| `POST` | `/security/decrypt` | admin |
| `POST` | `/security/verify` (multipart: `file`, `signature`) | cualquier usuario autenticado |
| `POST` | `/backups` | admin |
| `GET` | `/vat/{país}/{número}?use_cache=true\|false` | admin, commercial |
| `POST` | `/vat/batch?parallel=true\|false&use_cache=true\|false` | admin, commercial |
| `GET` | `/vat/stats` | admin, commercial |
| `GET` | `/health` | público |

## Posibles mejoras

- Fuente Unicode en las facturas PDF
- Tests automáticos
- Migraciones de base de datos (Alembic)

## Autor

**Eneko Rodríguez** · [GitHub](https://github.com/enekorodriguezg)

## Declaración de uso de IA

He utilizado **Claude** (Anthropic) como asistente de IA durante el desarrollo de este proyecto:

- **Diseño y orientación:** planificación de las funcionalidades según los requisitos de la asignatura, diseño de la aplicación y explicación de los conceptos y tecnologías utilizados.
- **Código:** propuestas de código paso a paso, que he revisado, adaptado, integrado y probado yo mismo, y revisión de mi código para encontrar errores.
- **Refactorización:** limpieza y formato finales de los archivos de código (en parte con Claude Code).
- **Documentación:** estos README.
- **Frontend web** (`frontend/`): generado con IA. No lo presento como trabajo propio para ninguna de las funcionalidades de la asignatura.

He integrado y probado cada funcionalidad personalmente y sé explicar su código.
