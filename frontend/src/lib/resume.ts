import { api } from "./api";
import { uid, type Profile } from "./store";

export type ExtractResult =
  | { status: "ok"; data: Partial<Profile> }
  | { status: "unavailable"; message: string };

export async function extractResume(file: File): Promise<ExtractResult> {
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return { status: "unavailable", message: "Only PDF files (.pdf) are supported for resume extraction." };
  }
  try {
    const res = await api.extractResume(file);
    return {
      status: "ok",
      data: {
        name: res.name || "",
        summary: res.summary || "",
        skills: res.skills ?? [],
        interests: res.interests ?? [],
        education: (res.education ?? []).map((item) => ({
          id: uid(),
          title: item,
          org: "",
          start: "",
          end: "",
          detail: "",
        })),
        experience: (res.past_companies ?? []).map((item) => ({
          id: uid(),
          title: "",
          org: item,
          start: "",
          end: "",
          detail: "",
        })),
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "PDF resume extraction failed.";
    return { status: "unavailable", message };
  }
}
