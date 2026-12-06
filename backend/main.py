"""FastAPI backend for Indian startup cold-email matching, drafting, and self-send tracking."""

from contextlib import asynccontextmanager
from datetime import datetime, timezone
from email.message import EmailMessage
import os
from pathlib import Path
import re
import smtplib
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from database import DB_PATH, create_tables, get_connection
from email_gen import generate_email_draft
from load_data import CSV_PATH, load_startups
from matcher import match_startups

ROOT_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"

MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_TOTAL_BYTES = 10 * 1024 * 1024

ALLOWED_MIME_BY_EXT: dict[str, tuple[str, str]] = {
    ".pdf": ("application", "pdf"),
    ".docx": (
        "application",
        "vnd.openxmlformats-officedocument.wordprocessingml.document",
    ),
}

ALLOWED_UPLOAD_MIMES: dict[str, set[str]] = {
    ".pdf": {"application/pdf", "application/octet-stream", ""},
    ".docx": {
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/octet-stream",
        "application/zip",
        "",
    },
}

# In-memory session cache mapping outreach_id -> {"profile_text", "match_reason"}.
# User profile text is never persisted to SQLite.
_session_context: dict[int, dict[str, str]] = {}


def _load_env() -> None:
    """Load environment variables from S_Box/.env if present."""
    if ROOT_ENV_PATH.exists():
        load_dotenv(ROOT_ENV_PATH)
    load_dotenv()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize SQLite tables and seed startups.csv if the startups table is empty."""
    _load_env()
    create_tables(DB_PATH)
    with get_connection(DB_PATH) as conn:
        count = conn.execute("SELECT COUNT(*) FROM startups").fetchone()[0]
    if count == 0 and CSV_PATH.exists():
        load_startups(CSV_PATH, DB_PATH)
    yield


app = FastAPI(
    title="Indian Startups Cold-Email Tool",
    description="Match candidate profile to Indian startups, draft via Groq, edit, and test self-send.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class MatchRequest(BaseModel):
    profile_text: str


class EmailGenerateRequest(BaseModel):
    outreach_id: int
    profile_text: str | None = None


class EmailUpdateRequest(BaseModel):
    draft_text: str


def _sanitize_filename(raw_name: str | None) -> str:
    """Strip directory components and unsafe characters from an uploaded filename."""
    base = Path(raw_name or "").name.strip()
    if not base:
        raise HTTPException(status_code=400, detail="Uploaded file must have a valid filename.")
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    if not cleaned or cleaned in {".", ".."}:
        raise HTTPException(status_code=400, detail="Uploaded filename is invalid.")
    return cleaned


def _validate_magic_bytes(ext: str, content: bytes) -> bool:
    """Verify basic file signature for PDF (%PDF-) and DOCX (ZIP PK header)."""
    if ext == ".pdf":
        return content.startswith(b"%PDF-")
    if ext == ".docx":
        return content.startswith(b"PK")
    return False


async def _prepare_attachments(files: list[UploadFile]) -> list[dict[str, Any]]:
    """Read, validate, and sanitize transient PDF/DOCX uploads in memory."""
    prepared: list[dict[str, Any]] = []
    total_bytes = 0

    for upload in files:
        safe_name = _sanitize_filename(upload.filename)
        ext = Path(safe_name).suffix.lower()
        if ext not in ALLOWED_MIME_BY_EXT:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type for '{safe_name}'. Only PDF and DOCX are allowed.",
            )

        content_type = (upload.content_type or "").lower().split(";")[0].strip()
        if content_type not in ALLOWED_UPLOAD_MIMES[ext]:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid MIME type '{content_type}' for '{safe_name}'.",
            )

        data = await upload.read()
        size = len(data)
        if size == 0:
            raise HTTPException(status_code=400, detail=f"File '{safe_name}' is empty.")
        if size > MAX_FILE_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"File '{safe_name}' exceeds the 5 MB per-file limit.",
            )

        total_bytes += size
        if total_bytes > MAX_TOTAL_BYTES:
            raise HTTPException(
                status_code=413,
                detail="Total attachment size exceeds the 10 MB limit.",
            )

        if not _validate_magic_bytes(ext, data):
            raise HTTPException(
                status_code=400,
                detail=f"File '{safe_name}' content does not match a valid {ext.upper()} file.",
            )

        maintype, subtype = ALLOWED_MIME_BY_EXT[ext]
        prepared.append(
            {
                "filename": safe_name,
                "size_bytes": size,
                "maintype": maintype,
                "subtype": subtype,
                "data": data,
            }
        )

    return prepared


def _split_subject_and_body(draft_text: str, startup_name: str) -> tuple[str, str]:
    """Extract Subject line if present; otherwise return a clean default subject."""
    lines = draft_text.strip().splitlines()
    if lines and lines[0].lower().startswith("subject:"):
        subject = lines[0].split(":", 1)[1].strip() or f"Reaching out — {startup_name}"
        body = "\n".join(lines[1:]).lstrip("\r\n")
        return subject, body
    return f"Reaching out — {startup_name}", draft_text.strip()


def _send_self_email(
    subject: str,
    body: str,
    startup_name: str,
    founder_name: str,
    email_guess: str,
    attachments: list[dict[str, Any]],
) -> str:
    """Send draft + transient attachments ONLY to SENDER_EMAIL for testing proof."""
    _load_env()
    sender_email = (os.getenv("SENDER_EMAIL") or "").strip()
    sender_password = (os.getenv("SENDER_EMAIL_PASSWORD") or "").strip()
    if not sender_email or not sender_password:
        raise HTTPException(
            status_code=500,
            detail="SENDER_EMAIL or SENDER_EMAIL_PASSWORD is not configured in .env.",
        )

    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
    smtp_port = int(os.getenv("SMTP_PORT", "465"))

    msg = EmailMessage()
    msg["From"] = sender_email
    # Safety guardrail: never address real founders; send strictly to self.
    msg["To"] = sender_email
    msg["Subject"] = f"[TEST] {subject}"

    test_banner = (
        f"[TESTING-ONLY SELF-SEND — Intended target: "
        f"{founder_name or 'Founder'} @ {startup_name} ({email_guess or 'no email'})]\n\n"
    )
    msg.set_content(test_banner + body)

    for att in attachments:
        msg.add_attachment(
            att["data"],
            maintype=att["maintype"],
            subtype=att["subtype"],
            filename=att["filename"],
        )

    try:
        if smtp_port == 465:
            with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15) as server:
                server.login(sender_email, sender_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
                server.starttls()
                server.login(sender_email, sender_password)
                server.send_message(msg)
    except smtplib.SMTPException as exc:
        raise HTTPException(status_code=502, detail=f"SMTP send failed: {exc}") from exc

    return sender_email


@app.get("/")
def health_check() -> dict[str, str]:
    """Basic health check endpoint."""
    return {"status": "ok"}


@app.post("/matches")
def create_matches(payload: MatchRequest) -> list[dict[str, Any]]:
    """Rank startups via TF-IDF cosine similarity and create draft outreach rows."""
    cleaned_profile = payload.profile_text.strip()
    if not cleaned_profile:
        raise HTTPException(status_code=400, detail="profile_text must not be empty.")

    ranked = match_startups(cleaned_profile, db_path=DB_PATH)
    if not ranked:
        return []

    response_items: list[dict[str, Any]] = []
    with get_connection(DB_PATH) as conn:
        for item in ranked:
            cursor = conn.execute(
                """
                INSERT INTO outreach (startup_id, match_score, draft_text, status, sent_at)
                VALUES (?, ?, NULL, 'draft', NULL)
                """,
                (item["startup_id"], item["match_score"]),
            )
            outreach_id = int(cursor.lastrowid)
            _session_context[outreach_id] = {
                "profile_text": cleaned_profile,
                "match_reason": item["match_reason"],
            }
            response_items.append(
                {
                    "outreach_id": outreach_id,
                    **item,
                }
            )
        conn.commit()

    return response_items


@app.get("/startup/{startup_id}")
def get_startup(startup_id: int) -> dict[str, Any]:
    """Return full details for a single startup and founder."""
    with get_connection(DB_PATH) as conn:
        row = conn.execute(
            "SELECT * FROM startups WHERE startup_id = ?",
            (startup_id,),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Startup not found.")
    return dict(row)


@app.post("/email/generate")
def generate_email(payload: EmailGenerateRequest) -> dict[str, Any]:
    """Generate a personalized email draft via Groq and save it into outreach.draft_text."""
    with get_connection(DB_PATH) as conn:
        row = conn.execute(
            """
            SELECT o.outreach_id, o.startup_id, o.match_score, s.*
            FROM outreach o
            JOIN startups s ON o.startup_id = s.startup_id
            WHERE o.outreach_id = ?
            """,
            (payload.outreach_id,),
        ).fetchone()

    if not row:
        raise HTTPException(status_code=404, detail="Outreach record not found.")

    row_dict = dict(row)
    cached = _session_context.get(payload.outreach_id, {})
    effective_profile = (
        payload.profile_text.strip()
        if payload.profile_text and payload.profile_text.strip()
        else cached.get("profile_text", "")
    )
    match_reason = cached.get("match_reason", "")

    try:
        draft_text = generate_email_draft(
            startup=row_dict,
            profile_text=effective_profile,
            match_score=row_dict["match_score"],
            match_reason=match_reason,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Groq draft generation failed: {exc}") from exc

    with get_connection(DB_PATH) as conn:
        conn.execute(
            "UPDATE outreach SET draft_text = ? WHERE outreach_id = ?",
            (draft_text, payload.outreach_id),
        )
        conn.commit()

    return {
        "outreach_id": payload.outreach_id,
        "startup_id": row_dict["startup_id"],
        "draft_text": draft_text,
    }


@app.put("/email/{outreach_id}")
def update_email_draft(outreach_id: int, payload: EmailUpdateRequest) -> dict[str, Any]:
    """Directly overwrite outreach.draft_text with the user's edited email."""
    cleaned_draft = payload.draft_text.strip()
    if not cleaned_draft:
        raise HTTPException(status_code=400, detail="draft_text must not be empty.")

    with get_connection(DB_PATH) as conn:
        existing = conn.execute(
            "SELECT outreach_id FROM outreach WHERE outreach_id = ?",
            (outreach_id,),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Outreach record not found.")

        conn.execute(
            "UPDATE outreach SET draft_text = ? WHERE outreach_id = ?",
            (cleaned_draft, outreach_id),
        )
        conn.commit()
        updated = conn.execute(
            "SELECT * FROM outreach WHERE outreach_id = ?",
            (outreach_id,),
        ).fetchone()

    return dict(updated)


@app.post("/outreach/{outreach_id}/send")
async def send_outreach(
    outreach_id: int,
    files: list[UploadFile] = File(default=[]),
) -> dict[str, Any]:
    """Send draft + optional transient PDF/DOCX attachments ONLY to SENDER_EMAIL."""
    with get_connection(DB_PATH) as conn:
        row = conn.execute(
            """
            SELECT o.*, s.startup_name, s.founder_name, s.email_guess
            FROM outreach o
            JOIN startups s ON o.startup_id = s.startup_id
            WHERE o.outreach_id = ?
            """,
            (outreach_id,),
        ).fetchone()

    if not row:
        raise HTTPException(status_code=404, detail="Outreach record not found.")

    row_dict = dict(row)
    draft_text = (row_dict.get("draft_text") or "").strip()
    if not draft_text:
        raise HTTPException(
            status_code=400,
            detail="Cannot send an empty draft. Generate or save draft_text first.",
        )

    attachments = await _prepare_attachments(files)
    subject, body = _split_subject_and_body(draft_text, row_dict["startup_name"])

    sent_to = _send_self_email(
        subject=subject,
        body=body,
        startup_name=row_dict["startup_name"],
        founder_name=row_dict.get("founder_name") or "",
        email_guess=row_dict.get("email_guess") or "",
        attachments=attachments,
    )

    sent_at = datetime.now(timezone.utc).isoformat()
    with get_connection(DB_PATH) as conn:
        conn.execute(
            "UPDATE outreach SET status = 'sent', sent_at = ? WHERE outreach_id = ?",
            (sent_at, outreach_id),
        )
        conn.commit()
        updated = conn.execute(
            "SELECT * FROM outreach WHERE outreach_id = ?",
            (outreach_id,),
        ).fetchone()

    return {
        **dict(updated),
        "sent_to": sent_to,
        "attached_files": [
            {"filename": a["filename"], "size_bytes": a["size_bytes"]}
            for a in attachments
        ],
    }


@app.get("/outreach")
def list_outreach() -> list[dict[str, Any]]:
    """Return full outreach tracker joined with startup and founder names."""
    with get_connection(DB_PATH) as conn:
        rows = conn.execute(
            """
            SELECT
                o.outreach_id,
                o.startup_id,
                s.startup_name,
                s.founder_name,
                s.email_guess,
                o.match_score,
                o.draft_text,
                o.status,
                o.sent_at
            FROM outreach o
            JOIN startups s ON o.startup_id = s.startup_id
            ORDER BY o.outreach_id DESC
            """
        ).fetchall()
    return [dict(r) for r in rows]
