#!/usr/bin/env bash
set -e

pyinstaller --onefile --clean --name nexsale-backup scripts/backup_data.py
pyinstaller --onefile --clean --name nexsale-maintenance scripts/maintenance.py

pyinstaller --onefile --clean --name nexsale-tcp-server --paths . --hidden-import pymysql scripts/stock_tcp_server.py
pyinstaller --onefile --clean --name nexsale-tcp-client scripts/stock_tcp_client.py

pyinstaller --onefile --clean --name nexsale-udp-server --paths . --hidden-import pymysql scripts/stock_udp_server.py
pyinstaller --onefile --clean --name nexsale-udp-client scripts/stock_udp_client.py

rm -rf build *.spec
echo "Executables created in dist/:"
ls -l dist/
