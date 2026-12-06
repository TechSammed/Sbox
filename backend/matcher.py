"""TF-IDF + cosine similarity matching logic for startups."""

from collections.abc import Mapping
from pathlib import Path
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from database import DB_PATH, get_connection


def build_startup_blob(startup: Mapping[str, Any]) -> str:
    """Combine sector and why_relevant into a single text blob for vectorization."""
    sector = (startup["sector"] or "").strip()
    why_relevant = (startup["why_relevant"] or "").strip()
    return f"{sector} {why_relevant}".strip()


def generate_match_reason(
    feature_names: Any,
    profile_row: Any,
    startup_row: Any,
    sector: str = "",
    top_k: int = 4,
) -> str:
    """Build a short match_reason string from overlapping TF-IDF terms."""
    shared_scores = profile_row.multiply(startup_row)
    if shared_scores.nnz == 0:
        sector_label = sector.strip() or "general startup profile"
        return f"No direct keyword overlap with your profile (sector: {sector_label})."

    # Rank overlapping features by product of TF-IDF weights (descending).
    indices = shared_scores.indices
    weights = shared_scores.data
    ranked_terms = [
        feature_names[idx]
        for idx, _ in sorted(zip(indices, weights), key=lambda x: x[1], reverse=True)
    ]

    # Deduplicate unigrams already covered by a selected bigram/phrase.
    selected: list[str] = []
    for term in ranked_terms:
        if any(term in chosen or chosen in term for chosen in selected):
            continue
        selected.append(term)
        if len(selected) >= top_k:
            break

    return f"Matched on shared keywords: {', '.join(selected)}"


def match_startups(
    profile_text: str,
    db_path: Path = DB_PATH,
    top_n: int | None = None,
) -> list[dict[str, Any]]:
    """Rank startups by TF-IDF cosine similarity against transient profile_text."""
    cleaned_profile = (profile_text or "").strip()
    if not cleaned_profile:
        raise ValueError("profile_text must not be empty.")

    with get_connection(db_path) as conn:
        rows = conn.execute("SELECT * FROM startups ORDER BY startup_id ASC").fetchall()

    if not rows:
        return []

    startups = [dict(row) for row in rows]
    corpus = [cleaned_profile] + [build_startup_blob(s) for s in startups]

    vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
    tfidf_matrix = vectorizer.fit_transform(corpus)
    feature_names = vectorizer.get_feature_names_out()

    profile_vec = tfidf_matrix[0:1]
    startup_vecs = tfidf_matrix[1:]
    similarities = cosine_similarity(profile_vec, startup_vecs).flatten()

    results: list[dict[str, Any]] = []
    for idx, (startup, score) in enumerate(zip(startups, similarities)):
        reason = generate_match_reason(
            feature_names=feature_names,
            profile_row=profile_vec,
            startup_row=startup_vecs[idx],
            sector=startup.get("sector") or "",
        )
        results.append(
            {
                **startup,
                "match_score": round(float(score), 4),
                "match_reason": reason,
            }
        )

    results.sort(key=lambda item: (-item["match_score"], item["startup_id"]))
    if top_n is not None:
        return results[:top_n]
    return results


if __name__ == "__main__":
    sample_profile = (
        "B.Tech CS graduate with Python, NLP, LLM fine-tuning, and GenAI "
        "conversational AI internship experience looking for ML engineering roles."
    )
    ranked = match_startups(sample_profile, top_n=8)
    print(f"Matched {len(ranked)} top startups for sample profile:\n")
    for rank, item in enumerate(ranked, start=1):
        print(
            f"{rank}. {item['startup_name']} ({item['sector']}) | "
            f"founder={item['founder_name']} <{item['email_guess']}> | "
            f"score={item['match_score']} | {item['match_reason']}"
        )
