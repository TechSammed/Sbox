import { describe, expect, it } from "vitest";
import { mapExtractedToProfile, mergeExtractedProfile } from "@/lib/resume";
import { emptyProfile, validateProfile } from "@/lib/store";

describe("resume extraction mapping and merge", () => {
  it("maps structured entries, email, and normalized phone numbers with commas intact", () => {
    const mapped = mapExtractedToProfile({
      name: "Asha Nair",
      email: "  ASHA.NAIR@Example.com ",
      contact: "(+91) 98765-43210",
      headline: "Backend Engineer · Python & AI",
      location: "Bengaluru, India",
      summary: "Built scalable Python APIs.",
      skills: ["Python", "python", "FastAPI"],
      roles: ["Backend Engineer", "AI Systems Intern"],
      industries: ["Developer Tools", "AI / ML"],
      interests: ["Distributed Systems", "LLM Evaluation"],
      experience: [
        {
          title: "Backend Intern",
          org: "PulseOps, Inc.",
          start: "May 2024",
          end: "Aug 2024",
          detail: "Cut latency by 38%.",
        },
      ],
      education: [
        {
          title: "B.Tech, Computer Science",
          org: "NITK, Surathkal",
          start: "2021",
          end: "2025",
          detail: "9.1 CGPA",
        },
      ],
      projects: [
        {
          title: "PromptBench",
          org: "Python, Groq, SQLite",
          start: "",
          end: "",
          detail: "Prompt regression harness.",
        },
      ],
    });

    expect(mapped.email).toBe("asha.nair@example.com");
    expect(mapped.contact).toBe("+91 98765 43210");
    expect(validateProfile({ ...emptyProfile, ...mapped })).toEqual({});
    expect(mapped.headline).toBe("Backend Engineer · Python & AI");
    expect(mapped.location).toBe("Bengaluru, India");
    expect(mapped.skills).toEqual(["Python", "FastAPI"]);
    expect(mapped.roles).toEqual(["Backend Engineer", "AI Systems Intern"]);
    expect(mapped.industries).toEqual(["Developer Tools", "AI / ML"]);
    expect(mapped.interests).toEqual(["Distributed Systems", "LLM Evaluation"]);
    expect(mapped.experience?.[0]?.org).toBe("PulseOps, Inc.");
    expect(mapped.education?.[0]?.title).toBe("B.Tech, Computer Science");
    expect(mapped.projects?.[0]?.title).toBe("PromptBench");
  });

  it("merges without duplicating existing entries or wiping contact details", () => {
    const current = {
      ...emptyProfile,
      contact: "+91 9876543210",
      email: "asha@example.com",
      skills: ["Python"],
      roles: ["Backend Engineer"],
      education: [
        { id: "e1", title: "B.Tech CS", org: "NITK", start: "2021", end: "2025", detail: "" },
      ],
    };
    const merged = mergeExtractedProfile(current, {
      name: "Asha Nair",
      skills: ["python", "React"],
      roles: ["backend engineer", "Full-Stack Developer"],
      industries: ["SaaS"],
      interests: ["AI Agents"],
      education: [
        { id: "e2", title: "B.Tech CS", org: "NITK", start: "2021", end: "2025", detail: "" },
      ],
      projects: [
        { id: "p1", title: "Sbox", org: "FastAPI, React", start: "", end: "", detail: "Startup matcher." },
      ],
    });

    expect(merged.contact).toBe("+91 9876543210");
    expect(merged.email).toBe("asha@example.com");
    expect(merged.skills).toEqual(["Python", "React"]);
    expect(merged.roles).toEqual(["Backend Engineer", "Full-Stack Developer"]);
    expect(merged.industries).toEqual(["SaaS"]);
    expect(merged.interests).toEqual(["AI Agents"]);
    expect(merged.education).toHaveLength(1);
    expect(merged.projects).toHaveLength(1);
  });
});
