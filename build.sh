#!/usr/bin/env bash
set -e

pyinstaller --onefile --clean --name nexsale-backup scripts/backup_data.py
pyinstaller --onefile --clean --name nexsale-maintenance scripts/maintenance.py

rm -rf build *.spec
echo "Executables created in dist/:"
ls -l dist/
