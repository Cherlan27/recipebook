"""Create the test accounts of the browser checks in a fresh database (#5).

The runner (`frontend/scripts/checkUi.mjs`) runs this after `/health` answers,
with the venv interpreter, `cwd` backend and the same `RECIPEBOOK_DATABASE_PATH`.
The startup migrations have created the schema by then. Accounts and password
come from `test-accounts.json`, the one place runner, seeder and checks share.
A wrong username spelling must not matter: the account command and the login
store and compare `search_key` values (design D2).
"""

import json
import os
import sqlite3
import sys
from pathlib import Path

# The runner starts this with `cwd` backend, but sys.path begins at the
# script's own folder, so the backend package needs an explicit path.
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from app.auth.passwords import hash_password
from app.models.normalize import search_key

accounts_path = Path(__file__).resolve().parent / "test-accounts.json"
accounts = json.loads(accounts_path.read_text(encoding="utf-8"))

names = [*accounts["users"], accounts["longUsername"]]
db_path = os.environ["RECIPEBOOK_DATABASE_PATH"]
password_hash = hash_password(accounts["password"])

db = sqlite3.connect(db_path)
for name in names:
    db.execute(
        "INSERT INTO users (username, username_key, password_hash, blocked)"
        " VALUES (?, ?, ?, 0)",
        (name, search_key(name), password_hash),
    )
db.commit()
db.close()
print(f"seeded accounts in {db_path}: {', '.join(names)}")