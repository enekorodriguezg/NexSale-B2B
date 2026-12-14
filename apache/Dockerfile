# Apache httpd with mod_wsgi: the NexSale REST service runs INSIDE Apache (R21).
# Build context: the project folder (see docker-compose.yml), so the service code can be copied.
FROM debian:bookworm-slim

# UID of the user that runs the service. Same as your Linux user, so the files it writes
# in the mounted folders (data/, config/, keys/, backups/) belong to you.
ARG APP_UID=1000

# Apache, the mod_wsgi module (binary Apache module for Python 3.11) and Python 3.11
RUN apt-get update \
    && apt-get install -y --no-install-recommends apache2 libapache2-mod-wsgi-py3 python3 python3-venv \
    && rm -rf /var/lib/apt/lists/*

# Python environment of the service, with the same libraries as before
COPY requirements.txt /app/requirements.txt
RUN python3 -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-cache-dir -r /app/requirements.txt

# Code of the service and its WSGI entry point
COPY server /app/server
COPY scripts /app/scripts
COPY apache/nexsale.wsgi /app/nexsale.wsgi
COPY apache/nexsale.conf /etc/apache2/sites-available/000-default.conf

RUN useradd --uid ${APP_UID} --no-create-home --shell /usr/sbin/nologin nexsale \
    && a2enmod wsgi \
    && ln -sf /dev/stdout /var/log/apache2/access.log \
    && ln -sf /dev/stderr /var/log/apache2/error.log

WORKDIR /app
EXPOSE 80

CMD ["apache2ctl", "-D", "FOREGROUND"]
