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


def _normalize_str_list(value: Any) -> list[str]:
    """Normalize a JSON value into a clean list of non-empty strings."""
    if isinstance(value, list):
        return [str(v).strip() for v in value if str(v).strip()]
    if isinstance(value, str) and value.strip():
        return [part.strip() for part in re.split(r"[,;\n]+", value) if part.strip()]
    return []


def extract_profile_from_resume_text(
    raw_text: str,
    model: str = DEFAULT_MODEL,
) -> dict[str, Any]:
    """Send extracted resume text to Groq and return structured profile JSON."""
    cleaned = (raw_text or "").strip()
    if not cleaned:
        raise ValueError("Resume text is empty.")

    client = _load_groq_client()
    system_prompt = (
        "Extract structured candidate details from the resume text.\n"
        "Return ONLY valid JSON (no markdown, no explanation) with these exact 6 keys:\n"
        "{\n"
        '  "name": "string",\n'
        '  "summary": "string",\n'
        '  "education": ["string"],\n'
        '  "past_companies": ["string"],\n'
        '  "skills": ["string"],\n'
        '  "interests": ["string"]\n'
        "}\n"
        "Rules:\n"
        "- Use ONLY facts present in the resume text. Do NOT invent anything.\n"
        "- For summary: if a summary/objective is present in the resume, clean and "
        "return it; if NO summary is present in the resume, write a concise 2-3 sentence "
        "professional summary strictly based on the candidate's real education, "
        "experience, and skills in the resume text.\n"
        "- If other fields are missing, return \"\" for name or [] for list fields.\n"
        "- For education include degree and institution strings; for past_companies "
        "include company/organization and role if stated."
    )

    request_kwargs: dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"Resume text:\n{cleaned[:12000]}"},
        ],
        "temperature": 0.1,
        "max_completion_tokens": 1200,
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
    return {
        "name": str(parsed.get("name") or "").strip(),
        "summary": str(parsed.get("summary") or "").strip(),
        "education": _normalize_str_list(parsed.get("education")),
        "past_companies": _normalize_str_list(parsed.get("past_companies")),
        "skills": _normalize_str_list(parsed.get("skills")),
        "interests": _normalize_str_list(parsed.get("interests")),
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
