"""FastAPI backend for Indian startup cold-email matching, drafting, and self-send tracking."""

import asyncio
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from email import encoders
from email.mime.base import MIMEBase
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, formatdate, make_msgid
from io import BytesIO
import json
import logging
import os
from pathlib import Path
import re
import smtplib
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from pypdf import PdfReader

from database import DB_PATH, create_tables, get_connection
from email_gen import extract_profile_from_resume_text, generate_email_draft
from load_data import CSV_PATH, load_startups
from matcher import match_startups

ROOT_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
logger = logging.getLogger("uvicorn.error")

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

# In-memory cache mapping outreach_id -> {"profile_text", "match_reason", "user_email"}.
# User email is persisted in SQLite (`user_profile` and `outreach.user_email`).
_session_context: dict[int, dict[str, str]] = {}
_session_profile: dict[str, str] = {}

EMAIL_REGEX = re.compile(r"^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$")
CONTACT_REGEX = re.compile(r"^\+?[\d ]+$")


def _normalize_email(raw: str | None) -> str:
    """Trim whitespace and lowercase an email address string."""
    return (raw or "").strip().lower()


def _validate_and_normalize_email(raw: str | None, field_name: str = "email address") -> str:
    """Validate format and return normalized lowercase email, or raise HTTP 400."""
    cleaned = _normalize_email(raw)
    if not cleaned or any(ch in cleaned for ch in ("\r", "\n")) or not EMAIL_REGEX.match(cleaned):
        raise HTTPException(
            status_code=400,
            detail=f"A valid {field_name} is required.",
        )
    return cleaned


def _mask_email(email: str | None) -> str:
    """Return a redacted representation such as s***@gmail.com for logs and API responses."""
    cleaned = _normalize_email(email)
    if "@" not in cleaned:
        return "***"
    local, domain = cleaned.split("@", 1)
    prefix = local[0] if local else "*"
    return f"{prefix}***@{domain}"


def _save_user_profile(name: str, contact: str, email: str, updated_at: str) -> None:
    """Persist the latest validated user profile (and email) in SQLite."""
    create_tables(DB_PATH)
    with get_connection(DB_PATH) as conn:
        conn.execute(
            """
            INSERT INTO user_profile (profile_id, name, contact, email, updated_at)
            VALUES (1, ?, ?, ?, ?)
            ON CONFLICT(profile_id) DO UPDATE SET
                name = excluded.name,
                contact = excluded.contact,
                email = excluded.email,
                updated_at = excluded.updated_at
            """,
            (name, contact, email, updated_at),
        )
        conn.commit()


def _load_stored_profile() -> dict[str, str] | None:
    """Load the persisted user_profile row from SQLite if present."""
    create_tables(DB_PATH)
    with get_connection(DB_PATH) as conn:
        row = conn.execute(
            "SELECT name, contact, email, updated_at FROM user_profile WHERE profile_id = 1"
        ).fetchone()
    return dict(row) if row else None


def _resolve_confirmation_recipient(
    explicit_email: str | None,
    outreach_ids: list[int] | None = None,
) -> tuple[str, str]:
    """Resolve and validate recipient email + display name from explicit arg, DB, or cache."""
    stored_profile = _load_stored_profile()
    display_name = (
        (stored_profile.get("name") if stored_profile else None)
        or _session_profile.get("name")
        or ""
    ).strip()

    if explicit_email is not None and explicit_email.strip():
        return _validate_and_normalize_email(explicit_email), display_name

    if outreach_ids:
        placeholders = ",".join("?" for _ in outreach_ids)
        with get_connection(DB_PATH) as conn:
            row = conn.execute(
                f"SELECT user_email FROM outreach WHERE outreach_id IN ({placeholders}) AND user_email IS NOT NULL AND user_email != '' ORDER BY outreach_id DESC LIMIT 1",
                outreach_ids,
            ).fetchone()
        if row and row["user_email"]:
            return _validate_and_normalize_email(row["user_email"]), display_name

    if stored_profile and stored_profile.get("email"):
        return _validate_and_normalize_email(stored_profile["email"]), display_name

    for oid in outreach_ids or []:
        cached = _session_context.get(oid, {}).get("user_email")
        if cached and cached.strip():
            return _validate_and_normalize_email(cached), display_name

    if _session_profile.get("email"):
        return _validate_and_normalize_email(_session_profile["email"]), display_name

    raise HTTPException(
        status_code=400,
        detail="No valid user email found. Save a valid email in My Profile first.",
    )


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


class ProfileSubmitRequest(BaseModel):
    name: str
    contact: str
    email: str
    profile_text: str | None = None


class MatchRequest(BaseModel):
    profile_text: str
    name: str | None = None
    contact: str | None = None
    email: str | None = None


class EmailGenerateRequest(BaseModel):
    outreach_id: int
    profile_text: str | None = None


class BatchEmailGenerateRequest(BaseModel):
    outreach_ids: list[int]
    profile_text: str | None = None


class EmailUpdateRequest(BaseModel):
    draft_text: str


class BatchConfirmationRequest(BaseModel):
    outreach_ids: list[int]
    reply_to: str | None = None
    attachment_names: list[str] = []


class ResendConfirmationRequest(BaseModel):
    reply_to: str | None = None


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


def _get_smtp_config() -> tuple[str, str, str, int, float]:
    """Load and validate SMTP credentials and connection config from environment."""
    _load_env()
    sender_email = _normalize_email(os.getenv("SENDER_EMAIL"))
    sender_password = (os.getenv("SENDER_EMAIL_PASSWORD") or "").strip()
    if not sender_email or not sender_password:
        raise HTTPException(
            status_code=500,
            detail="SENDER_EMAIL or SENDER_EMAIL_PASSWORD is not configured in environment settings.",
        )

    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip() or "smtp.gmail.com"
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_timeout = float(os.getenv("SMTP_TIMEOUT", "15"))
    return sender_email, sender_password, smtp_host, smtp_port, smtp_timeout


def _build_email_message(
    *,
    sender_email: str,
    to_address: str,
    subject: str,
    body: str,
    display_name: str = "Sbox",
    reply_to: str | None = None,
    attachments: list[dict[str, Any]] | None = None,
    html_body: str | None = None,
) -> tuple[MIMEText | MIMEMultipart, str]:
    """Build an RFC 5322 email (single-part UTF-8 text unless attachments/HTML are given)."""
    domain = sender_email.split("@", 1)[1] if "@" in sender_email else "localhost"
    message_id = make_msgid(domain=domain)

    if not attachments and not html_body:
        msg: MIMEText | MIMEMultipart = MIMEText(body, "plain", "utf-8")
    elif not attachments and html_body:
        msg = MIMEMultipart("alternative")
        msg.attach(MIMEText(body, "plain", "utf-8"))
        msg.attach(MIMEText(html_body, "html", "utf-8"))
    else:
        msg = MIMEMultipart("mixed")
        if html_body:
            alt = MIMEMultipart("alternative")
            alt.attach(MIMEText(body, "plain", "utf-8"))
            alt.attach(MIMEText(html_body, "html", "utf-8"))
            msg.attach(alt)
        else:
            msg.attach(MIMEText(body, "plain", "utf-8"))

        for att in attachments or []:
            part = MIMEBase(att["maintype"], att["subtype"])
            part.set_payload(att["data"])
            encoders.encode_base64(part)
            part.add_header("Content-Disposition", f'attachment; filename="{att["filename"]}"')
            msg.attach(part)

    msg["From"] = formataddr((display_name, sender_email))
    msg["To"] = to_address
    if reply_to:
        msg["Reply-To"] = reply_to
    msg["Subject"] = subject
    msg["Date"] = formatdate(localtime=False)
    msg["Message-ID"] = message_id
    return msg, message_id


def _dispatch_smtp_batch(
    *,
    sender_email: str,
    sender_password: str,
    smtp_host: str,
    smtp_port: int,
    smtp_timeout: float,
    messages: list[MIMEText | MIMEMultipart],
) -> None:
    """Deliver one or more messages over a single SMTP STARTTLS session with 1 transient retry."""
    if not messages:
        return

    sent_idx = 0
    last_exc: Exception | None = None
    for attempt in range(2):
        try:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=smtp_timeout) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(sender_email, sender_password)
                while sent_idx < len(messages):
                    refused = server.send_message(messages[sent_idx])
                    if refused:
                        raise smtplib.SMTPRecipientsRefused(refused)
                    sent_idx += 1
                return
        except smtplib.SMTPAuthenticationError as exc:
            raise HTTPException(
                status_code=502,
                detail="SMTP authentication failed. Verify SENDER_EMAIL and your Gmail App Password.",
            ) from exc
        except smtplib.SMTPRecipientsRefused as exc:
            raise HTTPException(
                status_code=502,
                detail="Recipient email address was refused by the SMTP server.",
            ) from exc
        except (
            smtplib.SMTPServerDisconnected,
            smtplib.SMTPConnectError,
            TimeoutError,
            OSError,
        ) as exc:
            last_exc = exc
            if attempt == 0:
                continue
            if isinstance(exc, TimeoutError):
                raise HTTPException(
                    status_code=502,
                    detail=f"SMTP connection timed out after {smtp_timeout:.0f}s.",
                ) from exc
            if isinstance(exc, smtplib.SMTPServerDisconnected):
                raise HTTPException(
                    status_code=502,
                    detail=f"SMTP server disconnected unexpectedly: {exc}",
                ) from exc
            raise HTTPException(
                status_code=502,
                detail=f"SMTP network/connection failed: {exc}",
            ) from exc
        except smtplib.SMTPException as exc:
            raise HTTPException(status_code=502, detail=f"SMTP delivery failed: {exc}") from exc

    if last_exc is not None:
        raise HTTPException(status_code=502, detail=f"SMTP delivery failed: {last_exc}")


def _dispatch_smtp(
    *,
    sender_email: str,
    sender_password: str,
    smtp_host: str,
    smtp_port: int,
    smtp_timeout: float,
    msg: MIMEText | MIMEMultipart,
) -> None:
    """Deliver a single message via SMTP STARTTLS with refusal inspection and 1 transient retry."""
    _dispatch_smtp_batch(
        sender_email=sender_email,
        sender_password=sender_password,
        smtp_host=smtp_host,
        smtp_port=smtp_port,
        smtp_timeout=smtp_timeout,
        messages=[msg],
    )


def send_email(
    to_address: str,
    subject: str,
    body: str,
    user_reply_to_email: str,
    attachments: list[dict[str, Any]] | None = None,
) -> str:
    """Send email via SMTP STARTTLS (port 587) with Reply-To set to user's profile email."""
    sender_email, sender_password, smtp_host, smtp_port, smtp_timeout = _get_smtp_config()
    reply_to = _normalize_email(user_reply_to_email) or sender_email
    msg, _ = _build_email_message(
        sender_email=sender_email,
        to_address=to_address,
        subject=subject,
        body=body,
        display_name="Sbox",
        reply_to=reply_to,
        attachments=attachments,
    )
    _dispatch_smtp(
        sender_email=sender_email,
        sender_password=sender_password,
        smtp_host=smtp_host,
        smtp_port=smtp_port,
        smtp_timeout=smtp_timeout,
        msg=msg,
    )
    return sender_email


def _build_self_test_message(
    *,
    sender_email: str,
    subject: str,
    body: str,
    startup_name: str,
    founder_name: str,
    email_guess: str,
    user_reply_to_email: str,
    attachments: list[dict[str, Any]],
) -> tuple[MIMEText | MIMEMultipart, str]:
    """Build test-mode email addressed strictly to SENDER_EMAIL (never founder email_guess)."""
    reply_to = _normalize_email(user_reply_to_email) or sender_email
    test_banner = (
        f"[TESTING-ONLY SELF-SEND — Intended target: "
        f"{founder_name or 'Founder'} @ {startup_name} ({email_guess or 'no email'}) | "
        f"Reply-To: {reply_to}]\n\n"
    )
    msg, _ = _build_email_message(
        sender_email=sender_email,
        to_address=sender_email,
        subject=f"[TEST] {subject}",
        body=test_banner + body,
        display_name="Sbox",
        reply_to=reply_to,
        attachments=attachments,
    )
    return msg, reply_to


def _send_self_email(
    subject: str,
    body: str,
    startup_name: str,
    founder_name: str,
    email_guess: str,
    user_reply_to_email: str,
    attachments: list[dict[str, Any]],
) -> tuple[str, str]:
    """Send draft + transient attachments ONLY to SENDER_EMAIL with Reply-To set to user."""
    sender_email, sender_password, smtp_host, smtp_port, smtp_timeout = _get_smtp_config()
    # Safety guardrail: to_address is strictly SENDER_EMAIL, never founder email_guess.
    msg, reply_to = _build_self_test_message(
        sender_email=sender_email,
        subject=subject,
        body=body,
        startup_name=startup_name,
        founder_name=founder_name,
        email_guess=email_guess,
        user_reply_to_email=user_reply_to_email,
        attachments=attachments,
    )
    _dispatch_smtp(
        sender_email=sender_email,
        sender_password=sender_password,
        smtp_host=smtp_host,
        smtp_port=smtp_port,
        smtp_timeout=smtp_timeout,
        msg=msg,
    )
    return sender_email, reply_to


def _format_human_utc(sent_at_iso: str) -> str:
    """Format an ISO-8601 timestamp into a readable UTC string for email receipts."""
    try:
        dt = datetime.fromisoformat(sent_at_iso.replace("Z", "+00:00"))
        return dt.astimezone(timezone.utc).strftime("%d %b %Y, %H:%M:%S UTC")
    except ValueError:
        return sent_at_iso


def send_confirmation_email(
    *,
    to_address: str,
    user_name: str,
    items: list[dict[str, Any]],
    attachment_names: list[str],
    sent_at: str,
    include_html: bool = False,
) -> dict[str, Any]:
    """Dedicated confirmation mailer sending single-part UTF-8 receipt directly to user email."""
    clean_to = _validate_and_normalize_email(to_address)
    masked_to = _mask_email(clean_to)
    if not items:
        return {
            "confirmation_sent": False,
            "confirmation_to": masked_to,
            "message_id": None,
            "error": "No outreach items to confirm.",
        }

    greeting = f"Hello {user_name}," if user_name.strip() else "Hello,"
    when_label = _format_human_utc(sent_at)
    att_line = ", ".join(attachment_names) if attachment_names else "None"
    ref_ids = ", ".join(f"#{it['outreach_id']}" for it in items if it.get("outreach_id"))

    if len(items) == 1:
        item = items[0]
        subject = f"Outreach summary: your message to {item['startup_name']}"
        details_block = (
            f"Messages submitted: 1\n"
            f"Startup: {item['startup_name']}\n"
            f"Founder: {item.get('founder_name') or 'Founder'}\n"
            f"Subject line: {item['subject']}\n"
        )
    else:
        subject = f"Outreach summary: {len(items)} startup messages submitted"
        item_lines = [
            f"- {it['startup_name']} ({it.get('founder_name') or 'Founder'}) — {it['subject']}"
            for it in items
        ]
        details_block = (
            f"Messages submitted: {len(items)}\n"
            + "\n".join(item_lines)
            + "\n"
        )

    text_body = (
        f"{greeting}\n\n"
        f"Your outreach submission in Sbox was recorded on {when_label}.\n\n"
        f"{details_block}"
        f"Attachments: {att_line}\n"
        + (f"Reference: {ref_ids}\n" if ref_ids else "")
        + "\nOutreach drafts in this environment are delivered to the workspace sandbox inbox "
        "while founder emails remain protected.\n\n"
        "Regards,\n"
        "Sbox\n"
    )

    html_body: str | None = None
    if include_html:
        escaped_lines = details_block.replace("&", "&amp;").replace("<", "&lt;").replace("\n", "<br/>")
        html_body = (
            f"<p>{greeting}</p>"
            f"<p>Your outreach submission in Sbox was recorded on {when_label}.</p>"
            f"<p>{escaped_lines}Attachments: {att_line}</p>"
            "<p>Outreach drafts in this environment are delivered to the workspace sandbox inbox "
            "while founder emails remain protected.</p>"
            "<p>Regards,<br/>Sbox</p>"
        )

    sender_email, sender_password, smtp_host, smtp_port, smtp_timeout = _get_smtp_config()
    msg, message_id = _build_email_message(
        sender_email=sender_email,
        to_address=clean_to,
        subject=subject,
        body=text_body,
        display_name="Sbox",
        reply_to=None,
        attachments=None,
        html_body=html_body,
    )

    try:
        _dispatch_smtp(
            sender_email=sender_email,
            sender_password=sender_password,
            smtp_host=smtp_host,
            smtp_port=smtp_port,
            smtp_timeout=smtp_timeout,
            msg=msg,
        )
        logger.info(
            "[send_confirmation] to=%s message_id=%s outcome=sent",
            masked_to,
            message_id,
        )
        return {
            "confirmation_sent": True,
            "confirmation_to": masked_to,
            "message_id": message_id,
            "error": None,
        }
    except HTTPException as exc:
        err_msg = str(exc.detail)
        logger.warning(
            "[send_confirmation] to=%s message_id=%s outcome=failed error=%s",
            masked_to,
            message_id,
            err_msg,
        )
        return {
            "confirmation_sent": False,
            "confirmation_to": masked_to,
            "message_id": message_id,
            "error": err_msg,
        }


@app.get("/")
def health_check() -> dict[str, str]:
    """Basic health check endpoint."""
    return {"status": "ok"}


def _extract_text_from_resume(filename: str, content: bytes) -> str:
    """Extract raw plain text from a validated PDF resume in memory."""
    ext = Path(filename).suffix.lower()
    if ext != ".pdf":
        raise HTTPException(
            status_code=400,
            detail="Only PDF resumes are accepted. Please upload a .pdf file.",
        )
    reader = PdfReader(BytesIO(content))
    pages = [(page.extract_text() or "").strip() for page in reader.pages]
    return "\n".join(p for p in pages if p)


@app.post("/profile/extract")
async def extract_profile_from_resume(file: UploadFile = File(...)) -> dict[str, Any]:
    """Extract and optimize structured profile fields from an uploaded PDF resume."""
    safe_name = _sanitize_filename(file.filename)
    if Path(safe_name).suffix.lower() != ".pdf":
        raise HTTPException(
            status_code=400,
            detail="Only PDF resumes are accepted. Please upload a .pdf file.",
        )

    prepared = await _prepare_attachments([file])
    item = prepared[0]
    try:
        raw_text = _extract_text_from_resume(item["filename"], item["data"])
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not read PDF resume: {exc}") from exc

    if not raw_text.strip():
        raise HTTPException(
            status_code=400,
            detail="No readable text found in PDF. Upload a text-based PDF resume.",
        )

    try:
        return extract_profile_from_resume_text(raw_text)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Groq resume extraction failed: {exc}") from exc


@app.post("/profile")
def submit_profile(payload: ProfileSubmitRequest) -> dict[str, str]:
    """Validate required profile fields, persist in SQLite user_profile, and capture UTC timestamp."""
    name = payload.name.strip()
    contact = payload.contact.strip()
    email = _validate_and_normalize_email(payload.email)

    if not name:
        raise HTTPException(status_code=400, detail="Full name is required.")
    digits_only = re.sub(r"[\s+]", "", contact)
    if not contact or not CONTACT_REGEX.match(contact) or not (7 <= len(digits_only) <= 15):
        raise HTTPException(
            status_code=400,
            detail="Contact must be a valid phone number (7-15 digits, + and spaces allowed).",
        )

    submitted_at = datetime.now(timezone.utc).isoformat()
    _save_user_profile(name=name, contact=contact, email=email, updated_at=submitted_at)
    _session_profile.update(
        {
            "name": name,
            "contact": contact,
            "email": email,
            "submitted_at": submitted_at,
        }
    )
    return dict(_session_profile)


@app.post("/matches")
def create_matches(payload: MatchRequest) -> list[dict[str, Any]]:
    """Rank startups via TF-IDF cosine similarity and create draft outreach rows."""
    cleaned_profile = payload.profile_text.strip()
    if not cleaned_profile:
        raise HTTPException(status_code=400, detail="profile_text must not be empty.")

    stored = _load_stored_profile()
    if payload.email is not None and payload.email.strip():
        user_email = _validate_and_normalize_email(payload.email)
    else:
        user_email = _normalize_email(
            (stored.get("email") if stored else None) or _session_profile.get("email")
        )
    submitted_at = (
        (stored.get("updated_at") if stored else None)
        or _session_profile.get("submitted_at")
        or datetime.now(timezone.utc).isoformat()
    )

    ranked = match_startups(cleaned_profile, db_path=DB_PATH)
    if not ranked:
        return []

    response_items: list[dict[str, Any]] = []
    create_tables(DB_PATH)
    with get_connection(DB_PATH) as conn:
        for item in ranked:
            cursor = conn.execute(
                """
                INSERT INTO outreach (startup_id, match_score, draft_text, status, sent_at, user_email)
                VALUES (?, ?, NULL, 'draft', NULL, ?)
                """,
                (item["startup_id"], item["match_score"], user_email or None),
            )
            outreach_id = int(cursor.lastrowid)
            _session_context[outreach_id] = {
                "profile_text": cleaned_profile,
                "match_reason": item["match_reason"],
                "user_email": user_email,
                "submitted_at": submitted_at,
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


@app.post("/email/generate-batch")
async def generate_email_batch(payload: BatchEmailGenerateRequest) -> dict[str, Any]:
    """Generate personalized drafts concurrently for multiple outreach_ids using Groq."""
    unique_ids = list(dict.fromkeys(payload.outreach_ids))
    if not unique_ids:
        raise HTTPException(status_code=400, detail="outreach_ids must not be empty.")

    placeholders = ",".join("?" for _ in unique_ids)
    with get_connection(DB_PATH) as conn:
        rows = conn.execute(
            f"""
            SELECT o.outreach_id, o.startup_id, o.match_score, s.*
            FROM outreach o
            JOIN startups s ON o.startup_id = s.startup_id
            WHERE o.outreach_id IN ({placeholders})
            """,
            unique_ids,
        ).fetchall()

    row_by_id = {int(r["outreach_id"]): dict(r) for r in rows}
    missing = [oid for oid in unique_ids if oid not in row_by_id]
    if missing:
        raise HTTPException(status_code=404, detail=f"Outreach record(s) not found: {missing}")

    def _generate_one(oid: int) -> dict[str, Any]:
        row_dict = row_by_id[oid]
        cached = _session_context.get(oid, {})
        effective_profile = (
            payload.profile_text.strip()
            if payload.profile_text and payload.profile_text.strip()
            else cached.get("profile_text", "")
        )
        draft_text = generate_email_draft(
            startup=row_dict,
            profile_text=effective_profile,
            match_score=row_dict["match_score"],
            match_reason=cached.get("match_reason", ""),
        )
        return {
            "outreach_id": oid,
            "startup_id": row_dict["startup_id"],
            "startup_name": row_dict["startup_name"],
            "founder_name": row_dict.get("founder_name") or "",
            "draft_text": draft_text,
        }

    loop = asyncio.get_running_loop()
    try:
        with ThreadPoolExecutor(max_workers=min(5, len(unique_ids))) as pool:
            drafts = await asyncio.gather(
                *[loop.run_in_executor(pool, _generate_one, oid) for oid in unique_ids]
            )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Groq batch draft generation failed: {exc}") from exc

    with get_connection(DB_PATH) as conn:
        for item in drafts:
            conn.execute(
                "UPDATE outreach SET draft_text = ? WHERE outreach_id = ?",
                (item["draft_text"], item["outreach_id"]),
            )
        conn.commit()

    return {"drafts": list(drafts)}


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


def _parse_outreach_ids(raw_ids: str) -> list[int]:
    """Parse outreach_ids from JSON array string or comma-separated integers."""
    cleaned = (raw_ids or "").strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="outreach_ids must not be empty.")
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, list):
            ids = [int(x) for x in parsed]
        else:
            ids = [int(parsed)]
    except (json.JSONDecodeError, TypeError, ValueError):
        try:
            ids = [int(part.strip()) for part in cleaned.split(",") if part.strip()]
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Invalid outreach_ids format.") from exc

    unique_ids = list(dict.fromkeys(ids))
    if not unique_ids:
        raise HTTPException(status_code=400, detail="outreach_ids must not be empty.")
    return unique_ids


@app.post("/outreach/send-batch")
async def send_outreach_batch(
    outreach_ids: str = Form(...),
    files: list[UploadFile] = File(default=[]),
    reply_to: str | None = Form(default=None),
) -> dict[str, Any]:
    """Send multiple drafts over ONE SMTP session to SENDER_EMAIL, then send 1 confirmation."""
    if reply_to is not None and reply_to.strip():
        _validate_and_normalize_email(reply_to)

    unique_ids = _parse_outreach_ids(outreach_ids)
    placeholders = ",".join("?" for _ in unique_ids)
    with get_connection(DB_PATH) as conn:
        rows = conn.execute(
            f"""
            SELECT o.*, s.startup_name, s.founder_name, s.email_guess
            FROM outreach o
            JOIN startups s ON o.startup_id = s.startup_id
            WHERE o.outreach_id IN ({placeholders})
            """,
            unique_ids,
        ).fetchall()

    row_by_id = {int(r["outreach_id"]): dict(r) for r in rows}
    missing = [oid for oid in unique_ids if oid not in row_by_id]
    if missing:
        raise HTTPException(status_code=404, detail=f"Outreach record(s) not found: {missing}")

    ordered_rows = [row_by_id[oid] for oid in unique_ids]
    empty_drafts = [r["startup_name"] for r in ordered_rows if not (r.get("draft_text") or "").strip()]
    if empty_drafts:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot send empty draft(s) for: {', '.join(empty_drafts)}",
        )

    confirmation_recipient, user_display_name = _resolve_confirmation_recipient(reply_to, unique_ids)
    attachments = await _prepare_attachments(files)
    sender_email, sender_password, smtp_host, smtp_port, smtp_timeout = _get_smtp_config()

    test_messages: list[MIMEText | MIMEMultipart] = []
    confirm_items: list[dict[str, Any]] = []
    for r in ordered_rows:
        subj, body = _split_subject_and_body(r.get("draft_text") or "", r["startup_name"])
        msg, _ = _build_self_test_message(
            sender_email=sender_email,
            subject=subj,
            body=body,
            startup_name=r["startup_name"],
            founder_name=r.get("founder_name") or "",
            email_guess=r.get("email_guess") or "",
            user_reply_to_email=confirmation_recipient,
            attachments=attachments,
        )
        test_messages.append(msg)
        confirm_items.append(
            {
                "outreach_id": int(r["outreach_id"]),
                "startup_name": r["startup_name"],
                "founder_name": r.get("founder_name") or "",
                "subject": subj,
            }
        )

    # Deliver all N test emails over ONE authenticated SMTP connection off the async loop.
    await asyncio.to_thread(
        _dispatch_smtp_batch,
        sender_email=sender_email,
        sender_password=sender_password,
        smtp_host=smtp_host,
        smtp_port=smtp_port,
        smtp_timeout=smtp_timeout,
        messages=test_messages,
    )

    sent_at = datetime.now(timezone.utc).isoformat()
    with get_connection(DB_PATH) as conn:
        for oid in unique_ids:
            conn.execute(
                "UPDATE outreach SET status = 'sent', sent_at = ?, user_email = COALESCE(?, user_email) WHERE outreach_id = ?",
                (sent_at, confirmation_recipient or None, oid),
            )
        conn.commit()

    confirmation_result = await asyncio.to_thread(
        send_confirmation_email,
        to_address=confirmation_recipient,
        user_name=user_display_name,
        items=confirm_items,
        attachment_names=[a["filename"] for a in attachments],
        sent_at=sent_at,
    )
    reason = "sent" if confirmation_result["confirmation_sent"] else "smtp_error"
    logger.info(
        "[send_outreach_batch] ids=%s sent_to=%s confirmation_sent=%s confirmation_to=%s message_id=%s reason=%s error=%s",
        unique_ids,
        _mask_email(sender_email),
        confirmation_result["confirmation_sent"],
        confirmation_result["confirmation_to"],
        confirmation_result["message_id"],
        reason,
        confirmation_result["error"],
    )

    return {
        "sent_ids": unique_ids,
        "sent_count": len(unique_ids),
        "sent_to": sender_email,
        "reply_to": confirmation_recipient,
        "sent_at": sent_at,
        "confirmation_sent": confirmation_result["confirmation_sent"],
        "confirmation_to": confirmation_result["confirmation_to"],
        "message_id": confirmation_result["message_id"],
        "error": confirmation_result["error"],
        "confirmation_reason": reason,
        "confirmation_error": confirmation_result["error"],
        "attached_files": [
            {"filename": a["filename"], "size_bytes": a["size_bytes"]}
            for a in attachments
        ],
    }


@app.post("/outreach/confirm-batch")
def confirm_outreach_batch(payload: BatchConfirmationRequest) -> Any:
    """Send one consolidated confirmation email to the user after a multi-item batch send."""
    unique_ids = list(dict.fromkeys(payload.outreach_ids))
    if not unique_ids:
        raise HTTPException(status_code=400, detail="outreach_ids must not be empty.")

    placeholders = ",".join("?" for _ in unique_ids)
    with get_connection(DB_PATH) as conn:
        rows = conn.execute(
            f"""
            SELECT o.outreach_id, o.draft_text, o.sent_at, o.user_email, s.startup_name, s.founder_name
            FROM outreach o
            JOIN startups s ON o.startup_id = s.startup_id
            WHERE o.outreach_id IN ({placeholders})
            """,
            unique_ids,
        ).fetchall()

    row_by_id = {int(r["outreach_id"]): dict(r) for r in rows}
    ordered_rows = [row_by_id[oid] for oid in unique_ids if oid in row_by_id]
    if not ordered_rows:
        raise HTTPException(status_code=404, detail="No matching outreach records found.")

    recipient, user_name = _resolve_confirmation_recipient(payload.reply_to, unique_ids)

    items = []
    for r in ordered_rows:
        subj, _ = _split_subject_and_body(r.get("draft_text") or "", r["startup_name"])
        items.append(
            {
                "outreach_id": r["outreach_id"],
                "startup_name": r["startup_name"],
                "founder_name": r.get("founder_name") or "",
                "subject": subj,
            }
        )

    sent_at = ordered_rows[-1].get("sent_at") or datetime.now(timezone.utc).isoformat()
    result = send_confirmation_email(
        to_address=recipient,
        user_name=user_name,
        items=items,
        attachment_names=payload.attachment_names,
        sent_at=sent_at,
    )
    if not result["confirmation_sent"]:
        return JSONResponse(
            status_code=502,
            content={"detail": result["error"], "confirmation_reason": "smtp_error", **result},
        )
    return {"confirmation_reason": "sent", **result}


@app.post("/outreach/{outreach_id}/send")
async def send_outreach(
    outreach_id: int,
    files: list[UploadFile] = File(default=[]),
    reply_to: str | None = Form(default=None),
    send_confirmation: bool = Form(default=True),
) -> dict[str, Any]:
    """Send draft + optional attachments ONLY to SENDER_EMAIL, then send confirmation to user."""
    if reply_to is not None and reply_to.strip():
        _validate_and_normalize_email(reply_to)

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

    confirmation_recipient = ""
    user_display_name = ""
    if send_confirmation:
        confirmation_recipient, user_display_name = _resolve_confirmation_recipient(
            reply_to, [outreach_id]
        )
    else:
        try:
            confirmation_recipient, user_display_name = _resolve_confirmation_recipient(
                reply_to, [outreach_id]
            )
        except HTTPException:
            confirmation_recipient = ""

    attachments = await _prepare_attachments(files)
    subject, body = _split_subject_and_body(draft_text, row_dict["startup_name"])

    sent_to, used_reply_to = await asyncio.to_thread(
        _send_self_email,
        subject=subject,
        body=body,
        startup_name=row_dict["startup_name"],
        founder_name=row_dict.get("founder_name") or "",
        email_guess=row_dict.get("email_guess") or "",
        user_reply_to_email=confirmation_recipient,
        attachments=attachments,
    )

    sent_at = datetime.now(timezone.utc).isoformat()
    with get_connection(DB_PATH) as conn:
        conn.execute(
            "UPDATE outreach SET status = 'sent', sent_at = ?, user_email = COALESCE(?, user_email) WHERE outreach_id = ?",
            (sent_at, confirmation_recipient or None, outreach_id),
        )
        conn.commit()
        updated = conn.execute(
            "SELECT * FROM outreach WHERE outreach_id = ?",
            (outreach_id,),
        ).fetchone()

    confirmation_result: dict[str, Any] = {
        "confirmation_sent": False,
        "confirmation_to": _mask_email(confirmation_recipient) if confirmation_recipient else None,
        "message_id": None,
        "error": None,
    }
    confirmation_reason = "skipped_batch_item"

    if send_confirmation:
        confirmation_result = await asyncio.to_thread(
            send_confirmation_email,
            to_address=confirmation_recipient,
            user_name=user_display_name,
            items=[
                {
                    "outreach_id": outreach_id,
                    "startup_name": row_dict["startup_name"],
                    "founder_name": row_dict.get("founder_name") or "",
                    "subject": subject,
                }
            ],
            attachment_names=[a["filename"] for a in attachments],
            sent_at=sent_at,
        )
        confirmation_reason = "sent" if confirmation_result["confirmation_sent"] else "smtp_error"

    logger.info(
        "[send_outreach] outreach_id=%s sent_to=%s reply_to=%s confirmation_sent=%s confirmation_to=%s message_id=%s reason=%s error=%s",
        outreach_id,
        _mask_email(sent_to),
        _mask_email(used_reply_to),
        confirmation_result["confirmation_sent"],
        confirmation_result["confirmation_to"],
        confirmation_result["message_id"],
        confirmation_reason,
        confirmation_result["error"],
    )

    return {
        **dict(updated),
        "sent_to": sent_to,
        "reply_to": used_reply_to,
        "confirmation_sent": confirmation_result["confirmation_sent"],
        "confirmation_to": confirmation_result["confirmation_to"],
        "message_id": confirmation_result["message_id"],
        "error": confirmation_result["error"],
        "confirmation_reason": confirmation_reason,
        "confirmation_error": confirmation_result["error"],
        "attached_files": [
            {"filename": a["filename"], "size_bytes": a["size_bytes"]}
            for a in attachments
        ],
    }


@app.post("/outreach/{outreach_id}/resend-confirmation")
def resend_outreach_confirmation(
    outreach_id: int,
    payload: ResendConfirmationRequest | None = None,
) -> Any:
    """Resend confirmation receipt for an outreach record to the stored or provided user email."""
    explicit_email = payload.reply_to if payload else None
    recipient, user_name = _resolve_confirmation_recipient(explicit_email, [outreach_id])

    with get_connection(DB_PATH) as conn:
        row = conn.execute(
            """
            SELECT o.outreach_id, o.draft_text, o.sent_at, s.startup_name, s.founder_name
            FROM outreach o
            JOIN startups s ON o.startup_id = s.startup_id
            WHERE o.outreach_id = ?
            """,
            (outreach_id,),
        ).fetchone()

    if not row:
        raise HTTPException(status_code=404, detail="Outreach record not found.")

    row_dict = dict(row)
    subj, _ = _split_subject_and_body(row_dict.get("draft_text") or "", row_dict["startup_name"])
    sent_at = row_dict.get("sent_at") or datetime.now(timezone.utc).isoformat()
    result = send_confirmation_email(
        to_address=recipient,
        user_name=user_name,
        items=[
            {
                "outreach_id": outreach_id,
                "startup_name": row_dict["startup_name"],
                "founder_name": row_dict.get("founder_name") or "",
                "subject": subj,
            }
        ],
        attachment_names=[],
        sent_at=sent_at,
    )
    if not result["confirmation_sent"]:
        return JSONResponse(
            status_code=502,
            content={"detail": result["error"], "confirmation_reason": "smtp_error", **result},
        )
    return {"confirmation_reason": "sent", **result}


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
