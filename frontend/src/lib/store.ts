// Frontend-only workspace state, kept in this browser (localStorage). The backend does not
// persist profile, pipeline or calendar data yet; swap these setters for API calls when it does.
import { useSyncExternalStore } from "react";
import type { Startup } from "./api";

export const STAGES = ["Saved", "Contacted", "Applied", "Follow-up", "Interview", "Offer", "Closed"] as const;
export type Stage = (typeof STAGES)[number];
export type Priority = "low" | "medium" | "high";

export interface Entry { id: string; title: string; org: string; start: string; end: string; detail: string }
export interface Profile {
  name: string; contact: string; email: string; headline: string; location: string; summary: string;
  submittedAt: string;
  skills: string[]; interests: string[]; roles: string[]; industries: string[];
  education: Entry[]; experience: Entry[]; projects: Entry[];
}
export interface AppItem {
  id: string; startupId: string; name: string; sector: string; stage: Stage; priority: Priority;
  tags: string[]; notes: string; score: number | null; updatedAt: string;
  history: { at: string; text: string }[];
}
export type EventKind = "deadline" | "follow-up" | "interview" | "meeting" | "reminder";
export interface CalEvent { id: string; title: string; date: string; time: string; kind: EventKind; startupName: string }
export interface Activity { id: string; at: string; kind: "match" | "outreach" | "sent" | "application" | "event" | "profile"; text: string }

export interface State {
  profile: Profile;
  saved: string[];
  matches: Startup[];
  matchesAt: string;
  selectedStartupIds: string[];
  recent: { id: string; name: string; at: string }[];
  apps: AppItem[];
  events: CalEvent[];
  activity: Activity[];
}

export const emptyProfile: Profile = {
  name: "", contact: "", email: "", headline: "", location: "", summary: "", submittedAt: "",
  skills: [], interests: [], roles: [], industries: [], education: [], experience: [], projects: [],
};
const initial: State = { profile: emptyProfile, saved: [], matches: [], matchesAt: "", selectedStartupIds: [], recent: [], apps: [], events: [], activity: [] };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTACT_RE = /^\+?[\d ]+$/;

export function validateProfile(p: Profile): { name?: string; contact?: string; email?: string } {
  const errors: { name?: string; contact?: string; email?: string } = {};
  if (!p.name.trim()) errors.name = "Full name is required.";
  const contact = p.contact.trim();
  const digits = contact.replace(/[\s+]/g, "");
  if (!contact) {
    errors.contact = "Contact phone number is required.";
  } else if (!CONTACT_RE.test(contact) || digits.length < 7 || digits.length > 15) {
    errors.contact = "Enter 7–15 digits (optional leading + and spaces allowed).";
  }
  const email = p.email.trim();
  if (!email) {
    errors.email = "Email address is required.";
  } else if (!EMAIL_RE.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  return errors;
}

export function isProfileComplete(p: Profile): boolean {
  const errs = validateProfile(p);
  return !errs.name && !errs.contact && !errs.email;
}

const KEY = "sbox.workspace.v1";
let state: State = initial;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function hydrateStore() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<State>;
      state = {
        ...initial,
        ...parsed,
        profile: { ...emptyProfile, ...(parsed.profile ?? {}) },
      };
    }
  } catch { /* ignore corrupt storage */ }
  emit();
}

export function setState(fn: (s: State) => Partial<State>) {
  state = { ...state, ...fn(state) };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota */ }
  emit();
}

export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => sel(state),
    () => sel(initial),
  );
}

export const uid = () => Math.random().toString(36).slice(2, 10);
export const now = () => new Date().toISOString();

export function log(kind: Activity["kind"], text: string) {
  setState((s) => ({ activity: [{ id: uid(), at: now(), kind, text }, ...s.activity].slice(0, 200) }));
}

export function toggleSaved(id: string) {
  setState((s) => ({ saved: s.saved.includes(id) ? s.saved.filter((x) => x !== id) : [...s.saved, id] }));
}

export function trackView(id: string, name: string) {
  setState((s) => ({ recent: [{ id, name, at: now() }, ...s.recent.filter((r) => r.id !== id)].slice(0, 8) }));
}

export function addToPipeline(st: Startup, stage: Stage = "Saved") {
  const existing = state.apps.find((a) => a.startupId === st.id);
  if (existing) return existing;
  const item: AppItem = {
    id: uid(), startupId: st.id, name: st.name, sector: st.sector, stage, priority: "medium",
    tags: [], notes: "", score: st.score, updatedAt: now(), history: [{ at: now(), text: `Added to ${stage}` }],
  };
  setState((s) => ({ apps: [item, ...s.apps] }));
  log("application", `Added ${st.name} to pipeline`);
  return item;
}

export function updateApp(id: string, patch: Partial<AppItem>, note?: string) {
  setState((s) => ({
    apps: s.apps.map((a) => a.id === id
      ? { ...a, ...patch, updatedAt: now(), history: note ? [{ at: now(), text: note }, ...a.history] : a.history }
      : a),
  }));
}

export function moveApp(id: string, stage: Stage) {
  const a = state.apps.find((x) => x.id === id);
  if (!a || a.stage === stage) return;
  updateApp(id, { stage }, `Moved to ${stage}`);
  log("application", `${a.name} → ${stage}`);
}
