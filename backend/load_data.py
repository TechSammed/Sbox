"""One-time / idempotent script to load startups.csv into SQLite."""

import csv
from pathlib import Path

from database import DB_PATH, create_tables, get_connection

CSV_PATH = Path(__file__).resolve().parent / "data" / "startups.csv"

EXPECTED_COLUMNS = (
    "startup_name",
    "sector",
    "stage",
    "website",
    "founder_name",
    "founder_linkedin",
    "why_relevant",
    "email_guess",
    "email_verified",
    "verification_method",
)


def _clean_row(raw_row: dict, line_num: int) -> dict[str, str]:
    """Validate and normalize a single CSV row."""
    if None in raw_row:
        raise ValueError(f"Line {line_num} has extra columns: {raw_row[None]}")

    cleaned = {col: (raw_row.get(col) or "").strip() for col in EXPECTED_COLUMNS}
    if not cleaned["startup_name"]:
        raise ValueError(f"Line {line_num} is missing required startup_name.")

    cleaned["email_verified"] = (
        cleaned["email_verified"].lower() if cleaned["email_verified"] else "not attempted"
    )
    return cleaned


def load_startups(csv_path: Path = CSV_PATH, db_path: Path = DB_PATH) -> tuple[int, int]:
    """Upsert startup rows from CSV into SQLite. Returns (inserted, updated) counts."""
    if not csv_path.exists():
        raise FileNotFoundError(f"CSV file not found: {csv_path}")

    create_tables(db_path)

    inserted = 0
    updated = 0

    with csv_path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        if not reader.fieldnames or any(col not in reader.fieldnames for col in EXPECTED_COLUMNS):
            raise ValueError(
                f"CSV header mismatch. Expected columns: {', '.join(EXPECTED_COLUMNS)}"
            )

        with get_connection(db_path) as conn:
            for line_num, raw_row in enumerate(reader, start=2):
                row = _clean_row(raw_row, line_num)

                existing = conn.execute(
                    "SELECT startup_id FROM startups WHERE startup_name = ?",
                    (row["startup_name"],),
                ).fetchone()

                if existing:
                    conn.execute(
                        """
                        UPDATE startups
                        SET sector = ?,
                            stage = ?,
                            website = ?,
                            founder_name = ?,
                            founder_linkedin = ?,
                            why_relevant = ?,
                            email_guess = ?,
                            email_verified = ?,
                            verification_method = ?
                        WHERE startup_id = ?
                        """,
                        (
                            row["sector"],
                            row["stage"],
                            row["website"],
                            row["founder_name"],
                            row["founder_linkedin"],
                            row["why_relevant"],
                            row["email_guess"],
                            row["email_verified"],
                            row["verification_method"],
                            existing["startup_id"],
                        ),
                    )
                    updated += 1
                else:
                    conn.execute(
                        """
                        INSERT INTO startups (
                            startup_name,
                            sector,
                            stage,
                            website,
                            founder_name,
                            founder_linkedin,
                            why_relevant,
                            email_guess,
                            email_verified,
                            verification_method
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            row["startup_name"],
                            row["sector"],
                            row["stage"],
                            row["website"],
                            row["founder_name"],
                            row["founder_linkedin"],
                            row["why_relevant"],
                            row["email_guess"],
                            row["email_verified"],
                            row["verification_method"],
                        ),
                    )
                    inserted += 1

            conn.commit()

    return inserted, updated


if __name__ == "__main__":
    inserted_count, updated_count = load_startups()
    with get_connection() as conn:
        total = conn.execute("SELECT COUNT(*) FROM startups").fetchone()[0]
    print(
        f"Loaded startups from {CSV_PATH}: "
        f"inserted={inserted_count}, updated={updated_count}, total_in_db={total}"
    )
