import type { Profile } from "./store";

// Flatten structured profile fields into the plain profile_text string expected by POST /matches.
export function profileToText(p: Profile): string {
  const parts = [
    p.name && `Name: ${p.name}`,
    p.headline,
    p.location && `Location: ${p.location}`,
    p.summary,
    p.skills.length && `Skills: ${p.skills.join(", ")}`,
    p.roles.length && `Preferred roles: ${p.roles.join(", ")}`,
    p.industries.length && `Preferred industries: ${p.industries.join(", ")}`,
    p.interests.length && `Interests: ${p.interests.join(", ")}`,
    p.experience.length &&
      `Experience: ${p.experience.map((e) => [e.title, e.org, e.detail].filter(Boolean).join(" ")).join("; ")}`,
    p.education.length &&
      `Education: ${p.education.map((e) => [e.title, e.org, e.detail].filter(Boolean).join(" ")).join("; ")}`,
    p.projects.length &&
      `Projects: ${p.projects.map((e) => [e.title, e.detail].filter(Boolean).join(" ")).join("; ")}`,
  ].filter(Boolean);
  return parts.join("\n").trim();
}

// Request body for POST /matches.
export const matchPayload = (p: Profile) => ({
  profile_text: profileToText(p),
  name: p.name.trim() || undefined,
  contact: p.contact.trim() || undefined,
  email: p.email.trim() || undefined,
});
