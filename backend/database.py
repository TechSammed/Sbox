"""SQLite database connection and table initialization."""

from pathlib import Path
import sqlite3

from models import OUTREACH_TABLE_SQL, STARTUPS_TABLE_SQL

DB_PATH = Path(__file__).resolve().parent / "cold_email.db"


def get_connection(db_path: Path = DB_PATH) -> sqlite3.Connection:
    """Return a SQLite connection with foreign key enforcement enabled."""
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def create_tables(db_path: Path = DB_PATH) -> None:
    """Create the startups and outreach tables if they do not exist."""
    with get_connection(db_path) as conn:
        conn.execute(STARTUPS_TABLE_SQL)
        conn.execute(OUTREACH_TABLE_SQL)
        conn.commit()


def print_schema(db_path: Path = DB_PATH) -> None:
    """Print PRAGMA table_info and foreign_key_list for both tables."""
    with get_connection(db_path) as conn:
        for table in ("startups", "outreach"):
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
