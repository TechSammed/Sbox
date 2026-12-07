// Backend attachment rules: PDF/DOCX only, 5 MB per file, 10 MB total. Files stay in browser memory.
export const MAX_FILE = 5 * 1024 * 1024;
export const MAX_TOTAL = 10 * 1024 * 1024;
const OK_EXT = [".pdf", ".docx"];

export function validateAttachments(existing: File[], incoming: File[]): { accepted: File[]; errors: string[] } {
  const errors: string[] = [];
  const accepted: File[] = [];
  let total = existing.reduce((n, f) => n + f.size, 0);
  for (const f of incoming) {
    const name = f.name.toLowerCase();
    if (!OK_EXT.some((e) => name.endsWith(e))) { errors.push(`${f.name}: only PDF or DOCX files are allowed`); continue; }
    if (f.size > MAX_FILE) { errors.push(`${f.name}: larger than 5 MB`); continue; }
    if (total + f.size > MAX_TOTAL) { errors.push(`${f.name}: would exceed the 10 MB total`); continue; }
    total += f.size;
    accepted.push(f);
  }
  return { accepted, errors };
}

export const formatBytes = (n: number) => (n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
