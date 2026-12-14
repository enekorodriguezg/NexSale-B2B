"""Process B (R14): creates a compressed backup of the application data files.

It is a standalone program: it is built as the executable "nexsale-backup" and started by the
maintenance program (process A, scripts/maintenance.py), which reads its exit code.
It can also be run by hand:
    python scripts/backup_data.py

Exit codes:
    0 -> backup created (its file name is printed on stdout)
    3 -> there are no data files to back up
    4 -> the backup file could not be written
    1 -> unexpected error (Python exits with 1 on an uncaught exception)
"""

import os
import sys
from datetime import datetime
import tarfile
from pathlib import Path

### --------------------------------------------------###

EXIT_OK = 0
EXIT_NOTHING_TO_BACKUP = 3
EXIT_WRITE_ERROR = 4

DATA_DIR = Path(os.getenv("DATA_DIR", "data"))
BACKUPS_DIR = Path(os.getenv("BACKUPS_DIR", "backups"))
SETTINGS_FILE = Path(os.getenv("SETTINGS_FILE_PATH", "config/settings.ini"))

FILES_TO_BACKUP = [DATA_DIR / "suppliers.json", DATA_DIR / "carriers.xml", SETTINGS_FILE]

### --------------------------------------------------###

def main() -> int:
    existing_files = [file for file in FILES_TO_BACKUP if file.exists()]
    if not existing_files:
        print("There are no data files to backup", file = sys.stderr)
        return EXIT_NOTHING_TO_BACKUP

    backup_file = BACKUPS_DIR / f"nexsale_backup_{datetime.now():%Y%m%d_%H%M%S}.tar.gz"
    try:
        BACKUPS_DIR.mkdir(parents = True, exist_ok = True)
        with tarfile.open(backup_file, "w:gz") as tar:
            for file in existing_files:
                tar.add(file, arcname = file.name)

    except OSError as e:
        print(f"Could not write the backup: {e}", file = sys.stderr)
        return EXIT_WRITE_ERROR

    print(backup_file.name)
    return EXIT_OK

if __name__ == "__main__":
    sys.exit(main())
