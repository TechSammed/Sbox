"""Offline founder email pattern generator + DNS MX / SMTP RCPT TO verifier.

Never sends mail (always stops before SMTP DATA) and reports catch-all domains
and blocked/unreachable SMTP ports honestly.
"""

import argparse
import csv
from pathlib import Path
import re
import smtplib
from urllib.parse import urlparse

import dns.exception
import dns.resolver

CSV_PATH = Path(__file__).resolve().parent / "data" / "startups.csv"


def extract_domain(website: str) -> str:
    """Extract bare domain from a website URL or domain string."""
    raw = (website or "").strip().lower()
    if not raw:
        return ""
    if "://" not in raw:
        raw = f"https://{raw}"
    host = (urlparse(raw).netloc or "").split(":")[0]
    return host.removeprefix("www.")


def generate_email_patterns(founder_name: str, domain: str) -> list[str]:
    """Generate common corporate email patterns from founder name and domain."""
    clean_domain = extract_domain(domain)
    if not clean_domain:
        return []

    tokens = re.findall(r"[a-z0-9]+", (founder_name or "").lower())
    if not tokens:
        return []

    first = tokens[0]
    candidates = [f"{first}@{clean_domain}"]

    if len(tokens) >= 2:
        last = tokens[-1]
        candidates.extend(
            [
                f"{first}.{last}@{clean_domain}",
                f"{first[0]}{last}@{clean_domain}",
                f"{first}{last}@{clean_domain}",
            ]
        )

    # Deduplicate while preserving priority order.
    seen: set[str] = set()
    ordered: list[str] = []
    for email in candidates:
        if email not in seen:
            seen.add(email)
            ordered.append(email)
    return ordered


def get_mx_hosts(domain: str, timeout: float = 5.0) -> list[str]:
    """Resolve MX hostnames for domain sorted by lowest preference value first."""
    clean_domain = extract_domain(domain)
    if not clean_domain:
        return []
    answers = dns.resolver.resolve(clean_domain, "MX", lifetime=timeout)
    records = sorted(answers, key=lambda r: int(r.preference))
    return [str(r.exchange).rstrip(".") for r in records if str(r.exchange).strip(".")]


def _check_smtp_candidates(
    mx_host: str,
    domain: str,
    candidates: list[str],
    probe_sender: str = "verify@example.com",
    timeout: float = 8.0,
) -> tuple[str, str, str]:
    """Run SMTP HELO + MAIL FROM + RCPT TO checks without ever sending DATA.

    Returns (best_email, email_verified, verification_method).
    """
    best_guess = candidates[0] if candidates else ""
    catchall_addr = f"zz-nonexistent-probe-948271@{domain}"

    with smtplib.SMTP(mx_host, 25, timeout=timeout) as smtp:
        smtp.helo("example.com")
        mail_code, _ = smtp.mail(probe_sender)
        if mail_code >= 400:
            return best_guess, "not attempted", f"SMTP MAIL FROM rejected ({mail_code})"

        # Probe catch-all behavior honestly before testing real candidate patterns.
        catch_code, _ = smtp.rcpt(catchall_addr)
        if catch_code in (250, 251):
            return best_guess, "unknown (catch-all)", "SMTP handshake (catch-all domain)"

        last_code: int | None = None
        for email in candidates:
            code, _ = smtp.rcpt(email)
            last_code = code
            if code in (250, 251):
                return email, "yes", "SMTP handshake"

        if last_code is not None and 500 <= last_code < 600:
            return best_guess, "no", "SMTP handshake"
        return best_guess, "not attempted", f"SMTP inconclusive ({last_code})"


def verify_startup_email(
    founder_name: str,
    website: str,
    existing_guess: str = "",
    timeout: float = 3.0,
) -> dict[str, str]:
    """Find best email pattern and verify via DNS MX + SMTP RCPT TO."""
    domain = extract_domain(website)
    patterns = generate_email_patterns(founder_name, domain)

    clean_existing = (existing_guess or "").strip().lower()
    if clean_existing and "@" in clean_existing:
        patterns = [clean_existing] + [p for p in patterns if p != clean_existing]

    fallback_email = patterns[0] if patterns else clean_existing
    if not domain or not patterns:
        return {
            "email_guess": fallback_email,
            "email_verified": "not attempted",
            "verification_method": "pattern-only (missing domain or founder name)",
        }

    try:
        mx_hosts = get_mx_hosts(domain, timeout=timeout)
    except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer, dns.resolver.NoNameservers):
        return {
            "email_guess": fallback_email,
            "email_verified": "no",
            "verification_method": "MX lookup failed (no MX records)",
        }
    except dns.exception.DNSException as exc:
        return {
            "email_guess": fallback_email,
            "email_verified": "not attempted",
            "verification_method": f"MX lookup error ({type(exc).__name__})",
        }

    if not mx_hosts:
        return {
            "email_guess": fallback_email,
            "email_verified": "no",
            "verification_method": "MX lookup failed (empty MX list)",
        }

    last_error = "SMTP unreachable"
    for mx_host in mx_hosts[:1]:
        try:
            email_out, status, method = _check_smtp_candidates(
                mx_host=mx_host,
                domain=domain,
                candidates=patterns,
                timeout=timeout,
            )
            return {
                "email_guess": email_out,
                "email_verified": status,
                "verification_method": f"{method} ({mx_host})",
            }
        except (TimeoutError, OSError, smtplib.SMTPException) as exc:
            last_error = f"{type(exc).__name__}: {exc}"

    return {
        "email_guess": fallback_email,
        "email_verified": "not attempted",
        "verification_method": f"MX verified ({mx_hosts[0]}); SMTP port 25 unreachable ({last_error})",
    }


def verify_csv_rows(
    csv_path: Path = CSV_PATH,
    limit: int = 12,
    update_csv: bool = False,
) -> list[dict[str, str]]:
    """Run offline verification against the first `limit` startups in CSV."""
    with csv_path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        fieldnames = list(reader.fieldnames or [])
        rows = list(reader)

    results: list[dict[str, str]] = []
    for row in rows[:limit]:
        outcome = verify_startup_email(
            founder_name=row.get("founder_name", ""),
            website=row.get("website", ""),
            existing_guess=row.get("email_guess", ""),
        )
        row["email_guess"] = outcome["email_guess"]
        row["email_verified"] = outcome["email_verified"]
        row["verification_method"] = outcome["verification_method"]
        results.append(
            {
                "startup_name": row.get("startup_name", ""),
                "founder_name": row.get("founder_name", ""),
                **outcome,
            }
        )

    if update_csv and fieldnames:
        with csv_path.open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            writer.writerows(rows)

    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Offline MX + SMTP RCPT TO verification for startups.csv"
    )
    parser.add_argument("--limit", type=int, default=12, help="Number of startups to check")
    parser.add_argument(
        "--update-csv",
        action="store_true",
        help="Write updated email_guess/email_verified/verification_method back to startups.csv",
    )
    args = parser.parse_args()

    verified_rows = verify_csv_rows(limit=args.limit, update_csv=args.update_csv)
    for idx, item in enumerate(verified_rows, start=1):
        print(
            f"{idx}. {item['startup_name']} ({item['founder_name']}) -> "
            f"{item['email_guess']} | verified={item['email_verified']} | "
            f"{item['verification_method']}"
        )
    if args.update_csv:
        print(f"\nUpdated first {len(verified_rows)} rows in {CSV_PATH}")
