"""Groq-powered personalized cold email draft generator."""

from collections.abc import Mapping
import json
import os
from pathlib import Path
import re
from typing import Any

from dotenv import load_dotenv
from groq import Groq

ROOT_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
DEFAULT_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")


def _load_groq_client() -> Groq:
    """Load GROQ_API_KEY from environment or root .env and return a Groq client."""
    if ROOT_ENV_PATH.exists():
        load_dotenv(ROOT_ENV_PATH)
    load_dotenv()

    api_key = (os.getenv("GROQ_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is missing. Set it in S_Box/.env.")
    return Groq(api_key=api_key)


def build_email_prompt(
    startup: Mapping[str, Any],
    profile_text: str = "",
    match_score: float | None = None,
    match_reason: str = "",
) -> tuple[str, str]:
    """Build system and user messages combining candidate profile and startup facts."""
    startup_name = (startup.get("startup_name") or "").strip()
    founder_name = (startup.get("founder_name") or "").strip() or "Founder"
    sector = (startup.get("sector") or "").strip()
    stage = (startup.get("stage") or "").strip()
    website = (startup.get("website") or "").strip()
    why_relevant = (startup.get("why_relevant") or "").strip()

    system_prompt = (
        "You write concise, natural, high-signal cold emails from job-seekers to "
        "Indian startup founders. Every email must feel personally written, never "
        "templated.\n"
        "Strict rules:\n"
        "- Output ONLY 'Subject: <short specific subject>' on line 1, a blank line, "
        "and the email body.\n"
        "- Keep the body under 125 words.\n"
        "- Connect concrete details from the candidate's background directly to the "
        "startup's sector, stage, and why_relevant focus.\n"
        "- ZERO hallucination: NEVER invent years of experience, percentages, user "
        "counts, past employers, projects, or a person's name. Use ONLY facts "
        "explicitly written in the prompt.\n"
        "- Avoid generic clichés ('I hope this email finds you well', 'writing to "
        "express my interest', 'esteemed organization', 'synergy').\n"
        "- NEVER output bracketed placeholders like [Your Name] or [Company]. If no "
        "candidate name appears in Candidate background, end simply with 'Best,' and "
        "nothing after it."
    )

    profile_section = (
        (profile_text or "").strip()
        or "Not provided — focus on startup context."
    )
    match_context_lines = []
    if match_score is not None:
        match_context_lines.append(f"Match score (TF-IDF): {match_score}")
    if match_reason.strip():
        match_context_lines.append(f"Shared signal: {match_reason.strip()}")
    match_context = "\n".join(match_context_lines) if match_context_lines else "N/A"

    user_prompt = (
        f"Target Startup: {startup_name}\n"
        f"Founder: {founder_name}\n"
        f"Sector: {sector}\n"
        f"Stage: {stage}\n"
        f"Website: {website}\n"
        f"Why relevant: {why_relevant}\n"
        f"Match context: {match_context}\n\n"
        f"Candidate background:\n{profile_section}\n\n"
        "Draft a tailored cold email to this founder."
    )
    return system_prompt, user_prompt


def generate_email_draft(
    startup: Mapping[str, Any],
    profile_text: str = "",
    match_score: float | None = None,
    match_reason: str = "",
    model: str = DEFAULT_MODEL,
) -> str:
    """Call Groq chat completions to generate a personalized cold email draft."""
    client = _load_groq_client()
    system_prompt, user_prompt = build_email_prompt(
        startup=startup,
        profile_text=profile_text,
        match_score=match_score,
        match_reason=match_reason,
    )

    request_kwargs: dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.6,
        "max_completion_tokens": 1500,
    }
    if model.startswith(("openai/gpt-oss", "qwen/")):
        request_kwargs["reasoning_effort"] = "low"

    response = client.chat.completions.create(**request_kwargs)

    draft = (response.choices[0].message.content or "").strip()
    if not draft:
        raise RuntimeError("Groq API returned an empty email draft.")
    return draft


def _normalize_str_list(value: Any, *, max_items: int | None = None) -> list[str]:
    """Normalize a JSON value into a deduplicated list of non-empty strings."""
    if isinstance(value, list):
        raw_items = [str(v).strip() for v in value if str(v).strip()]
    elif isinstance(value, str) and value.strip():
        raw_items = [part.strip() for part in re.split(r"[,;\n]+", value) if part.strip()]
    else:
        raw_items = []

    seen: set[str] = set()
    cleaned: list[str] = []
    for item in raw_items:
        key = item.lower()
        if key in seen:
            continue
        seen.add(key)
        cleaned.append(item)
        if max_items is not None and len(cleaned) >= max_items:
            break
    return cleaned


def _pick_first_str(mapping: Mapping[str, Any], *keys: str) -> str:
    """Return the first non-empty trimmed string value from candidate keys."""
    for key in keys:
        val = mapping.get(key)
        if val is not None:
            text = str(val).strip()
            if text:
                return text
    return ""


def _normalize_entry_list(
    value: Any,
    *,
    fallback_field: str = "title",
) -> list[dict[str, str]]:
    """Normalize structured profile entries (experience, education, projects)."""
    if not isinstance(value, list):
        return []

    entries: list[dict[str, str]] = []
    seen: set[tuple[str, str, str]] = set()
    for item in value:
        if isinstance(item, Mapping):
            title = _pick_first_str(item, "title", "role", "degree", "name")
            org = _pick_first_str(
                item,
                "org",
                "organization",
                "company",
                "institution",
                "school",
                "university",
                "stack",
                "tech_stack",
            )
            start = _pick_first_str(item, "start", "start_date", "from")
            end = _pick_first_str(item, "end", "end_date", "to")
            raw_detail = item.get("detail") or item.get("details") or item.get("highlights") or item.get("description") or item.get("summary")
            if isinstance(raw_detail, list):
                detail = " ".join(str(part).strip() for part in raw_detail if str(part).strip())
            else:
                detail = str(raw_detail or "").strip()
            entry = {
                "title": title,
                "org": org,
                "start": start,
                "end": end,
                "detail": detail,
            }
        elif isinstance(item, str) and item.strip():
            entry = {
                "title": item.strip() if fallback_field == "title" else "",
                "org": item.strip() if fallback_field == "org" else "",
                "start": "",
                "end": "",
                "detail": "",
            }
        else:
            continue

        if not (entry["title"] or entry["org"] or entry["detail"]):
            continue
        dedupe_key = (
            entry["title"].lower(),
            entry["org"].lower(),
            entry["start"].lower(),
        )
        if dedupe_key in seen:
            continue
        seen.add(dedupe_key)
        entries.append(entry)

    return entries


_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_YEAR_RANGE_RE = re.compile(r"^\s*(?:19|20)\d{2}\s*[-–—/]\s*(?:19|20)\d{2}\s*$")
_PHONE_CANDIDATE_RE = re.compile(r"\(?\+?\d[\d\s().\-–—]{6,20}\d")


def _clean_email(value: Any, fallback_text: str = "") -> str:
    """Return a normalized lowercase email from model output or resume text."""
    for source in (str(value or "").strip(), fallback_text[:2500], fallback_text):
        if not source:
            continue
        match = _EMAIL_RE.search(source)
        if match:
            return match.group(0).strip().lower()
    return ""


def _normalize_phone(raw: str) -> str:
    """Normalize a phone string to match /^[+]?[\\d ]+$/ with 7-15 digits."""
    stripped = (raw or "").strip()
    if not stripped or _YEAR_RANGE_RE.match(stripped):
        return ""
    has_plus = stripped.lstrip("(").strip().startswith("+")
    digit_groups = re.findall(r"\d+", stripped)
    if not digit_groups:
        return ""
    digits_only = "".join(digit_groups)
    if not (7 <= len(digits_only) <= 15):
        return ""
    normalized = " ".join(digit_groups)
    return f"+{normalized}" if has_plus else normalized


def _clean_contact(value: Any, fallback_text: str = "") -> str:
    """Extract and normalize candidate phone number compatible with backend/frontend rules."""
    direct = _normalize_phone(str(value or ""))
    if direct:
        return direct
    for chunk in (fallback_text[:2500], fallback_text):
        if not chunk:
            continue
        for match in _PHONE_CANDIDATE_RE.finditer(chunk):
            candidate = match.group(0)
            if _YEAR_RANGE_RE.match(candidate):
                continue
            normalized = _normalize_phone(candidate)
            if not normalized:
                continue
            digits_count = len(re.sub(r"\D", "", normalized))
            if digits_count >= 10 or normalized.startswith("+"):
                return normalized
    return ""


def extract_profile_from_resume_text(
    raw_text: str,
    model: str = DEFAULT_MODEL,
) -> dict[str, Any]:
    """Send extracted resume text to Groq and return structured, optimized profile JSON."""
    cleaned = (raw_text or "").strip()
    if not cleaned:
        raise ValueError("Resume text is empty.")

    client = _load_groq_client()
    system_prompt = (
        "Extract and optimize structured candidate profile data from the resume text.\n"
        "Return ONLY valid JSON (no markdown fences, no commentary) with this exact shape:\n"
        "{\n"
        '  "name": "string",\n'
        '  "email": "string",\n'
        '  "contact": "string",\n'
        '  "headline": "string",\n'
        '  "location": "string",\n'
        '  "summary": "string",\n'
        '  "skills": ["string"],\n'
        '  "roles": ["string"],\n'
        '  "industries": ["string"],\n'
        '  "interests": ["string"],\n'
        '  "experience": [{"title": "string", "org": "string", "start": "string", "end": "string", "detail": "string"}],\n'
        '  "education": [{"title": "string", "org": "string", "start": "string", "end": "string", "detail": "string"}],\n'
        '  "projects": [{"title": "string", "org": "string", "start": "string", "end": "string", "detail": "string"}]\n'
        "}\n"
        "Strict rules:\n"
        "- Stay 100% grounded in facts present in the resume. Do NOT fabricate contacts, companies, degrees, dates, projects, or metrics.\n"
        "- Optimize phrasing so every filled field is concise, crisp, and ready for a candidate startup-outreach profile.\n"
        "- email: candidate's email address if present in the resume, else \"\".\n"
        "- contact: candidate's phone number using only digits, spaces, and optional leading + (e.g. \"+91 98765 43210\"), or \"\" if not in the resume.\n"
        "- headline: a punchy 3-8 word profile headline reflecting the candidate's current level and core focus (or \"\" if unclear).\n"
        "- location: city/region/country if mentioned in the resume, else \"\".\n"
        "- summary: if a summary/objective exists, polish it into 2-3 tight professional sentences; otherwise synthesize a grounded 2-3 sentence bio strictly from the resume's real education, experience, projects, and skills.\n"
        "- skills: clean, deduplicated technical tools, languages, frameworks, and core domain skills (max 18 items).\n"
        "- roles (preferred roles): 2-5 target job/internship titles cleanly inferred from the candidate's stated objective, past job titles, projects, and skill stack (e.g., \"Backend Engineer\", \"AI/ML Intern\"). Return [] only if there is no relevant signal.\n"
        "- industries (preferred industries): 2-5 relevant startup sectors cleanly inferred from the candidate's work domains, projects, or coursework (e.g., \"Developer Tools\", \"AI / ML\", \"FinTech\"). Return [] if unclear.\n"
        "- interests (career interests): 2-6 concise career or technical interest themes drawn from stated interests/objectives or specialized work/projects (e.g., \"LLM Systems\", \"Distributed Backends\"). Return [] if none apply.\n"
        "- experience: list each internship, job, or research role as an object with title=role/title, org=company/organization, start=start date/year (or \"\"), end=end date/year or \"Present\" (or \"\"), detail=1-2 sentence optimized highlight preserving real metrics. Return [] if absent.\n"
        "- education: list each degree/diploma/school as an object with title=degree/program, org=university/school name, start=start year (or \"\"), end=end/expected year (or \"\"), detail=GPA, honors, or focus area if stated (else \"\"). Return [] if absent.\n"
        "- projects: list key projects as objects with title=project name, org=tech stack or context (e.g. \"FastAPI, React\" or \"Capstone\"), start=\"\", end=\"\", detail=1-2 sentence optimized description of what was built and any stated outcome. Return [] if absent."
    )

    request_kwargs: dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"Resume text:\n{cleaned[:16000]}"},
        ],
        "temperature": 0.1,
        "max_completion_tokens": 2500,
    }
    if model.startswith(("openai/gpt-oss", "qwen/")):
        request_kwargs["reasoning_effort"] = "low"

    response = client.chat.completions.create(**request_kwargs)
    raw_out = (response.choices[0].message.content or "").strip()
    if not raw_out:
        raise RuntimeError("Groq API returned an empty extraction response.")

    # Strip optional ```json ... ``` fences if emitted.
    fenced = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_out, flags=re.IGNORECASE).strip()
    match = re.search(r"\{.*\}", fenced, flags=re.DOTALL)
    if not match:
        raise RuntimeError("Groq extraction output was not valid JSON.")

    parsed = json.loads(match.group(0))
    experience = _normalize_entry_list(parsed.get("experience"), fallback_field="org")
    past_companies = _normalize_str_list(parsed.get("past_companies"))
    if not experience and past_companies:
        experience = _normalize_entry_list(past_companies, fallback_field="org")
    if not past_companies and experience:
        past_companies = _normalize_str_list(
            [item["org"] or item["title"] for item in experience]
        )

    return {
        "name": str(parsed.get("name") or "").strip(),
        "email": _clean_email(parsed.get("email"), cleaned),
        "contact": _clean_contact(parsed.get("contact") or parsed.get("phone"), cleaned),
        "headline": str(parsed.get("headline") or "").strip(),
        "location": str(parsed.get("location") or "").strip(),
        "summary": str(parsed.get("summary") or "").strip(),
        "skills": _normalize_str_list(parsed.get("skills"), max_items=18),
        "roles": _normalize_str_list(
            parsed.get("roles") or parsed.get("preferred_roles"),
            max_items=6,
        ),
        "industries": _normalize_str_list(
            parsed.get("industries") or parsed.get("preferred_industries"),
            max_items=6,
        ),
        "interests": _normalize_str_list(
            parsed.get("interests") or parsed.get("career_interests"),
            max_items=8,
        ),
        "education": _normalize_entry_list(parsed.get("education"), fallback_field="title"),
        "experience": experience,
        "projects": _normalize_entry_list(parsed.get("projects"), fallback_field="title"),
        "past_companies": past_companies,
    }


if __name__ == "__main__":
    from matcher import match_startups

    sample_profile = (
        "Final-year B.Tech CS student with Python, PyTorch, NLP, and LLM fine-tuning "
        "project experience; built an Indic RAG chatbot during my internship."
    )
    top_matches = match_startups(sample_profile, top_n=1)
    if not top_matches:
        raise SystemExit("No startups found in database. Run load_data.py first.")

    top = top_matches[0]
    print(
        f"Generating draft for: {top['startup_name']} "
        f"(Founder: {top['founder_name']}, score={top['match_score']})\n"
        f"Match reason: {top['match_reason']}\n"
        + "-" * 60
    )
    email_text = generate_email_draft(
        startup=top,
        profile_text=sample_profile,
        match_score=top["match_score"],
        match_reason=top["match_reason"],
    )
    print(email_text)
