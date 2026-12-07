// In-memory document tray (never uploaded or stored). Cleared on reload, per backend rules.
import { useSyncExternalStore } from "react";
let files: File[] = [];
const ls = new Set<() => void>();
export const docs = {
  get: () => files,
  set: (f: File[]) => { files = f; ls.forEach((l) => l()); },
};
const EMPTY: File[] = [];
export const useDocs = () => useSyncExternalStore((l) => { ls.add(l); return () => ls.delete(l); }, () => files, () => EMPTY);
