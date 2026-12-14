"""Process A (R14): NexSale maintenance program.

Built as the executable "nexsale-maintenance". It starts process B (the executable "nexsale-backup",
which must be in the same folder), waits for it and reads its exit code to tell the user what happened.

Usage (from the project folder, where data/ and config/ are):
    ./dist/nexsale-maintenance backup     -> creates a backup
    ./dist/nexsale-maintenance list       -> lists the existing backups
"""

import os
import subprocess
import sys
from pathlib import Path

### --------------------------------------------------###

BACKUP_TIMEOUT_SECONDS = 60
BACKUPS_DIR = Path(os.getenv("BACKUPS_DIR", "backups"))

MESSAGES_BY_EXIT_CODE = {
    0: "Backup created",
    3: "There are no data files to back up",
    4: "The backup file could not be written"
}

### --------------------------------------------------###

def _backup_command() -> list[str]:
    if getattr(sys, "frozen", False):
        return [str(Path(sys.executable).parent / "nexsale-backup")]

    return [sys.executable, str(Path(__file__).parent / "backup_data.py")]

### --------------------------------------------------###

def run_backup() -> int:
    command = _backup_command()
    try:
        result = subprocess.run(command, capture_output = True, text = True, timeout = BACKUP_TIMEOUT_SECONDS)

    except FileNotFoundError:
        print(f"Error: the backup program was not found ({command[-1]})", file = sys.stderr)
        return 1

    except subprocess.TimeoutExpired:
        print(f"Error: the backup program did not finish in {BACKUP_TIMEOUT_SECONDS} seconds", file = sys.stderr)
        return 1

    message = MESSAGES_BY_EXIT_CODE.get(result.returncode, "The backup program failed unexpectedly")
    print(f"Process B finished with exit code {result.returncode}: {message}")

    if result.returncode == 0:
        print(f"File: {BACKUPS_DIR / result.stdout.strip()}")
    elif result.stderr.strip():
        print(f"Details: {result.stderr.strip()}")
    return 0 if result.returncode == 0 else 1

def list_backups() -> int:
    backups = sorted(BACKUPS_DIR.glob("nexsale_backup_*.tar.gz"))
    if not backups:
        print("There are no backups yet")
    for backup in backups:
        print(f"{backup.name}   ({backup.stat().st_size} bytes)")
    return 0

def main() -> int:
    if len(sys.argv) != 2 or sys.argv[1] not in ("backup", "list"):
        print(__doc__)
        return 2
    return run_backup() if sys.argv[1] == "backup" else list_backups()

if __name__ == "__main__":
    sys.exit(main())
