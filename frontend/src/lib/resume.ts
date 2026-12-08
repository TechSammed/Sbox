import { api, type ExtractedResume, type ExtractedResumeEntry } from "./api";
import { uid, type Entry, type Profile } from "./store";

export type ExtractResult =
  | { status: "ok"; data: Partial<Profile> }
  | { status: "unavailable"; message: string };

function normalizeEntries(
  items: (ExtractedResumeEntry | string)[] | undefined,
  fallbackField: "title" | "org",
): Entry[] {
  if (!Array.isArray(items)) return [];
  const entries: Entry[] = [];
  for (const item of items) {
    if (typeof item === "string") {
      const cleaned = item.trim();
      if (!cleaned) continue;
      entries.push({
        id: uid(),
        title: fallbackField === "title" ? cleaned : "",
        org: fallbackField === "org" ? cleaned : "",
        start: "",
        end: "",
        detail: "",
      });
      continue;
    }
    if (item && typeof item === "object") {
      const entry: Entry = {
        id: uid(),
        title: String(item.title ?? "").trim(),
        org: String(item.org ?? "").trim(),
        start: String(item.start ?? "").trim(),
        end: String(item.end ?? "").trim(),
        detail: String(item.detail ?? "").trim(),
      };
      if (entry.title || entry.org || entry.detail) {
        entries.push(entry);
      }
    }
  }
  return entries;
}

function dedupeStrings(existing: string[], incoming: string[] | undefined): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const raw of [...existing, ...(incoming ?? [])]) {
    const cleaned = raw.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

function dedupeEntries(existing: Entry[], incoming: Entry[] | undefined): Entry[] {
  if (!incoming?.length) return existing;
  const result: Entry[] = [];
  const seen = new Set<string>();
  for (const item of [...existing, ...incoming]) {
    const title = item.title.trim();
    const org = item.org.trim();
    const start = item.start.trim();
    const detail = item.detail.trim();
    if (!title && !org && !detail) continue;
    const key = `${title.toLowerCase()}|${org.toLowerCase()}|${start.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      id: item.id || uid(),
      title,
      org,
      start,
      end: item.end.trim(),
      detail,
    });
  }
  return result;
}

function normalizeContact(raw: string | undefined): string {
  const stripped = (raw ?? "").trim();
  if (!stripped) return "";
  const hasPlus = stripped.replace(/^\(+/, "").trim().startsWith("+");
  const groups = stripped.match(/\d+/g);
  if (!groups) return "";
  const digits = groups.join("");
  if (digits.length < 7 || digits.length > 15) return "";
  const normalized = groups.join(" ");
  return hasPlus ? `+${normalized}` : normalized;
}

export function mapExtractedToProfile(res: ExtractedResume): Partial<Profile> {
  const experience = res.experience?.length
    ? normalizeEntries(res.experience, "org")
    : normalizeEntries(res.past_companies, "org");

  return {
    name: (res.name || "").trim(),
    email: (res.email || "").trim().toLowerCase(),
    contact: normalizeContact(res.contact),
    headline: (res.headline || "").trim(),
    location: (res.location || "").trim(),
    summary: (res.summary || "").trim(),
    skills: dedupeStrings([], res.skills),
    roles: dedupeStrings([], res.roles),
    industries: dedupeStrings([], res.industries),
    interests: dedupeStrings([], res.interests),
    education: normalizeEntries(res.education, "title"),
    experience,
    projects: normalizeEntries(res.projects, "title"),
  };
}

export function mergeExtractedProfile(current: Profile, extracted: Partial<Profile>): Profile {
  return {
    ...current,
    name: extracted.name?.trim() || current.name,
    email: extracted.email?.trim() || current.email,
    contact: extracted.contact?.trim() || current.contact,
    headline: extracted.headline?.trim() || current.headline,
    location: extracted.location?.trim() || current.location,
    summary: extracted.summary?.trim() || current.summary,
    skills: dedupeStrings(current.skills, extracted.skills),
    roles: dedupeStrings(current.roles, extracted.roles),
    industries: dedupeStrings(current.industries, extracted.industries),
    interests: dedupeStrings(current.interests, extracted.interests),
    education: dedupeEntries(current.education, extracted.education),
    experience: dedupeEntries(current.experience, extracted.experience),
    projects: dedupeEntries(current.projects, extracted.projects),
  };
}

export async function extractResume(file: File): Promise<ExtractResult> {
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return { status: "unavailable", message: "Only PDF files (.pdf) are supported for resume extraction." };
  }
  try {
    const res = await api.extractResume(file);
    return {
      status: "ok",
      data: mapExtractedToProfile(res),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "PDF resume extraction failed.";
    return { status: "unavailable", message };
  }
}
