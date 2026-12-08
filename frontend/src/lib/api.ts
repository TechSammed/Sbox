// Centralized client for the Sbox FastAPI backend. The backend is the source of truth:
// responses are normalized for display only, never re-ranked or recomputed.
export const API_BASE_URL = (import.meta.env["VITE_API_BASE_URL"] as string | undefined)?.replace(/\/$/, "") ?? "";

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE_URL) throw new ApiError("The Sbox API address (VITE_API_BASE_URL) is not configured.", 0);
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, init);
  } catch {
    throw new ApiError("Couldn't reach the Sbox API. Check that the backend is running.", 0);
  }
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const detail = data && typeof data === "object" && "detail" in data ? (data as { detail: unknown }).detail : null;
    throw new ApiError(typeof detail === "string" ? detail : `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

const json = (body: unknown, method = "POST"): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

type Raw = Record<string, unknown>;
const str = (o: Raw, ...keys: string[]) => {
  for (const k of keys) {
    const v = o[k];
    if (v !== undefined && v !== null && v !== "") return String(v);
  }
  return "";
};

export function resolveLinkedinUrl(linkedin: string, founder: string, startupName: string): { href: string; isSearch: boolean } | null {
  const raw = linkedin.trim();
  if (/^https?:\/\//i.test(raw)) {
    return { href: raw, isSearch: false };
  }
  if (/^(www\.)?linkedin\.com\//i.test(raw)) {
    return { href: `https://${raw}`, isSearch: false };
  }
  const query = `${founder} ${startupName}`.trim();
  if (!query) return null;
  return {
    href: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(query)}`,
    isSearch: true,
  };
}

export interface Startup {
  id: string;
  outreachId: string;
  name: string;
  sector: string;
  stage: string;
  founder: string;
  website: string;
  linkedin: string;
  email: string;
  verification: string;
  score: number | null;
  reason: string;
  description: string;
  rank: number;
  raw: Raw;
}

export function normalizeStartup(o: Raw, rank = 0): Startup {
  const nested = (o["startup"] && typeof o["startup"] === "object" ? (o["startup"] as Raw) : {}) as Raw;
  const m = { ...nested, ...o };
  const s = m["match_score"] ?? m["score"];
  const v = m["verification_status"] ?? m["verified"] ?? m["email_verified"];
  return {
    id: str(m, "startup_id", "id", "_id"),
    outreachId: str(m, "outreach_id"),
    name: str(m, "startup_name", "name", "company", "company_name") || "Untitled startup",
    sector: str(m, "sector", "industry"),
    stage: str(m, "stage", "funding_stage"),
    founder: str(m, "founder_name", "founder", "founders"),
    website: str(m, "website", "url", "website_url"),
    linkedin: str(m, "linkedin", "linkedin_url", "founder_linkedin"),
    email: str(m, "email_guess", "email", "founder_email", "contact_email"),
    verification: typeof v === "boolean" ? (v ? "verified" : "unverified") : v ? String(v) : "",
    score: s === undefined || s === null || s === "" ? null : Number(s),
    reason: str(m, "match_reason", "reason", "explanation"),
    description: str(m, "why_relevant", "description", "summary", "about", "one_liner"),
    rank,
    raw: m,
  };
}

function asList(data: unknown, ...keys: string[]): Raw[] {
  if (Array.isArray(data)) return data as Raw[];
  if (data && typeof data === "object") {
    for (const k of keys) {
      const v = (data as Raw)[k];
      if (Array.isArray(v)) return v as Raw[];
    }
  }
  return [];
}

export interface Outreach {
  id: string;
  startupId: string;
  startupName: string;
  subject: string;
  body: string;
  status: string;
  createdAt: string;
  raw: Raw;
}

function splitDraftText(draftText: string): { subject: string; body: string } {
  const trimmed = draftText.trim();
  if (!trimmed) return { subject: "", body: "" };
  const lines = trimmed.split(/\r?\n/);
  if (lines[0]?.toLowerCase().startsWith("subject:")) {
    const subject = lines[0].slice(lines[0].indexOf(":") + 1).trim();
    const body = lines.slice(1).join("\n").replace(/^\r?\n+/, "");
    return { subject, body };
  }
  return { subject: "", body: trimmed };
}

function combineDraftText(subject: string, body: string): string {
  const s = subject.trim();
  const b = body.trim();
  return s ? `Subject: ${s}\n\n${b}` : b;
}

export function normalizeOutreach(o: Raw): Outreach {
  const draftText = str(o, "draft_text");
  const split = draftText ? splitDraftText(draftText) : { subject: "", body: "" };
  return {
    id: str(o, "outreach_id", "id", "_id"),
    startupId: str(o, "startup_id"),
    startupName: str(o, "startup_name", "company"),
    subject: str(o, "subject", "email_subject") || split.subject,
    body: str(o, "body", "email_body", "content", "email") || split.body,
    status: str(o, "status") || "draft",
    createdAt: str(o, "sent_at", "created_at", "createdAt"),
    raw: o,
  };
}

export interface ExtractedResumeEntry {
  title?: string;
  org?: string;
  start?: string;
  end?: string;
  detail?: string;
}

export interface ExtractedResume {
  name: string;
  email?: string;
  contact?: string;
  headline?: string;
  location?: string;
  summary: string;
  skills: string[];
  roles?: string[];
  industries?: string[];
  interests: string[];
  education: (ExtractedResumeEntry | string)[];
  experience?: (ExtractedResumeEntry | string)[];
  projects?: (ExtractedResumeEntry | string)[];
  past_companies?: string[];
}

export interface ProfileSubmissionResponse {
  name: string;
  contact: string;
  email: string;
  submitted_at: string;
}

export interface SendOutreachResponse {
  outreach_id: number;
  startup_id: number;
  status: string;
  sent_at: string;
  sent_to: string;
  reply_to: string;
  confirmation_sent?: boolean;
  confirmation_to?: string | null;
  message_id?: string | null;
  error?: string | null;
  confirmation_reason?: string | null;
  confirmation_error?: string | null;
}

export interface BatchConfirmationResponse {
  confirmation_sent: boolean;
  confirmation_to?: string | null;
  message_id?: string | null;
  error?: string | null;
  confirmation_reason?: string | null;
  confirmation_error?: string | null;
}

export interface BatchSendResponse extends BatchConfirmationResponse {
  sent_ids: number[];
  sent_count: number;
  sent_to: string;
  reply_to: string;
  sent_at: string;
}

export const api = {
  health: () => request<unknown>("/"),
  submitProfile: async (payload: { name: string; contact: string; email: string; profile_text?: string }) =>
    request<ProfileSubmissionResponse>("/profile", json(payload)),
  extractResume: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<ExtractedResume>("/profile/extract", { method: "POST", body: fd });
  },
  matches: async (profile: unknown) =>
    asList(await request<unknown>("/matches", json(profile)), "matches", "results", "data").map((r, i) => normalizeStartup(r, i + 1)),
  startup: async (id: string) => normalizeStartup(await request<Raw>(`/startup/${encodeURIComponent(id)}`)),
  generateEmail: async (payload: unknown) => normalizeOutreach(await request<Raw>("/email/generate", json(payload))),
  generateBatch: async (payload: { outreach_ids: number[]; profile_text?: string }) => {
    const res = await request<{ drafts: Raw[] }>("/email/generate-batch", json(payload));
    return (res.drafts ?? []).map(normalizeOutreach);
  },
  updateEmail: async (id: string, payload: { subject: string; body: string }) =>
    request<Raw>(`/email/${encodeURIComponent(id)}`, json({ draft_text: combineDraftText(payload.subject, payload.body) }, "PUT")),
  send: async (id: string, files: File[], replyToEmail?: string, sendConfirmation = true) => {
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    if (replyToEmail && replyToEmail.trim()) fd.append("reply_to", replyToEmail.trim());
    fd.append("send_confirmation", sendConfirmation ? "true" : "false");
    return request<SendOutreachResponse>(`/outreach/${encodeURIComponent(id)}/send`, { method: "POST", body: fd });
  },
  sendBatch: async (outreachIds: number[], files: File[], replyToEmail?: string) => {
    const fd = new FormData();
    fd.append("outreach_ids", JSON.stringify(outreachIds));
    files.forEach((f) => fd.append("files", f));
    if (replyToEmail && replyToEmail.trim()) fd.append("reply_to", replyToEmail.trim());
    return request<BatchSendResponse>("/outreach/send-batch", { method: "POST", body: fd });
  },
  confirmBatch: async (payload: { outreach_ids: number[]; reply_to?: string; attachment_names?: string[] }) =>
    request<BatchConfirmationResponse>("/outreach/confirm-batch", json(payload)),
  resendConfirmation: async (outreachId: string, replyToEmail?: string) =>
    request<BatchConfirmationResponse>(
      `/outreach/${encodeURIComponent(outreachId)}/resend-confirmation`,
      json(replyToEmail && replyToEmail.trim() ? { reply_to: replyToEmail.trim() } : {}),
    ),
  outreach: async () => asList(await request<unknown>("/outreach"), "outreach", "items", "data").map(normalizeOutreach),
};
