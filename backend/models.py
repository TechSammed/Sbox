"""SQLite table schema definitions for startups, outreach, and user profile."""

STARTUPS_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS startups (
    startup_id INTEGER PRIMARY KEY AUTOINCREMENT,
    startup_name TEXT NOT NULL,
    sector TEXT,
    stage TEXT,
    website TEXT,
    founder_name TEXT,
    founder_linkedin TEXT,
    why_relevant TEXT,
    email_guess TEXT,
    email_verified TEXT NOT NULL DEFAULT 'not attempted',
    verification_method TEXT
);
"""

OUTREACH_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS outreach (
    outreach_id INTEGER PRIMARY KEY AUTOINCREMENT,
    startup_id INTEGER NOT NULL,
    match_score REAL NOT NULL,
    draft_text TEXT,
    status TEXT NOT NULL DEFAULT 'draft',
    sent_at TEXT,
    user_email TEXT,
    FOREIGN KEY (startup_id) REFERENCES startups(startup_id)
);
"""

USER_PROFILE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS user_profile (
    profile_id INTEGER PRIMARY KEY CHECK (profile_id = 1),
    name TEXT NOT NULL,
    contact TEXT NOT NULL,
    email TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""
