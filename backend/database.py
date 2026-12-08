"""SQLite database connection, migrations, and persistent Azure path resolution."""

import os
from pathlib import Path
import sqlite3

from models import OUTREACH_TABLE_SQL, STARTUPS_TABLE_SQL, USER_PROFILE_TABLE_SQL


def resolve_db_path() -> Path:
    """Resolve SQLite path: DB_PATH env > Azure persistent /home/data > local backend dir."""
    env_path = (os.getenv("DB_PATH") or "").strip()
    if env_path:
        path = Path(env_path)
    elif os.getenv("WEBSITE_SITE_NAME") or Path("/home/site/wwwroot").exists():
        path = Path("/home/data/cold_email.db")
    else:
        path = Path(__file__).resolve().parent / "cold_email.db"
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


DB_PATH = resolve_db_path()


def get_connection(db_path: Path = DB_PATH) -> sqlite3.Connection:
    """Return a SQLite connection with busy timeout and foreign key enforcement enabled."""
    Path(db_path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA busy_timeout = 30000;")
    return conn


def create_tables(db_path: Path = DB_PATH) -> None:
    """Create startups, outreach, and user_profile tables and migrate missing columns."""
    with get_connection(db_path) as conn:
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute(STARTUPS_TABLE_SQL)
        conn.execute(OUTREACH_TABLE_SQL)
        conn.execute(USER_PROFILE_TABLE_SQL)
        outreach_cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(outreach);").fetchall()
        }
        if "user_email" not in outreach_cols:
            conn.execute("ALTER TABLE outreach ADD COLUMN user_email TEXT;")
        conn.commit()


def print_schema(db_path: Path = DB_PATH) -> None:
    """Print PRAGMA table_info and foreign_key_list for tables."""
    with get_connection(db_path) as conn:
        for table in ("startups", "outreach", "user_profile"):
            print(f"\n=== TABLE: {table} ===")
            rows = conn.execute(f"PRAGMA table_info({table});").fetchall()
            for row in rows:
                print(dict(row))

        fk_rows = conn.execute("PRAGMA foreign_key_list(outreach);").fetchall()
        print("\n=== FOREIGN KEYS: outreach ===")
        for row in fk_rows:
            print(dict(row))


if __name__ == "__main__":
    create_tables()
    print(f"Database ready at: {DB_PATH}")
    print_schema()
