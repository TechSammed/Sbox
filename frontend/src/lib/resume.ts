// Resume extraction adapter. The backend has no extraction endpoint yet, so the default
// extractor reports "unavailable" and the UI falls back to manual review. Plug a real
// implementation in here when the API exists; the UI flow does not change.
import type { Profile } from "./store";

export type ExtractResult = { status: "ok"; data: Partial<Profile> } | { status: "unavailable"; message: string };

export async function extractResume(_file: File): Promise<ExtractResult> {
  return { status: "unavailable", message: "Automatic extraction isn't connected to the Sbox backend yet." };
}
