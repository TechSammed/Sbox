import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, FileText, Info, Loader2, Paperclip, Sparkles, Trash2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState, PageHeader, Panel } from "@/components/sbox/ui";
import { api } from "@/lib/api";
import { formatBytes, MAX_FILE, MAX_TOTAL, validateAttachments } from "@/lib/attachments";
import { docs, useDocs } from "@/lib/documents";
import { log, setState, uid } from "@/lib/store";

export const Route = createFileRoute("/documents")({
  head: () => ({
    meta: [
      { title: "Documents — Sbox" },
      { name: "description", content: "Stage your PDF resume and DOCX attachments for outreach." },
      { property: "og:title", content: "Documents — Sbox" },
      { property: "og:description", content: "In-memory attachment tray for founder outreach." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DocumentsPage,
});

function DocumentsPage() {
  const navigate = useNavigate();
  const files = useDocs();
  const inputRef = useRef<HTMLInputElement>(null);
  const [extracting, setExtracting] = useState<string | null>(null);

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  const pct = Math.min(100, Math.round((totalBytes / MAX_TOTAL) * 100));

  const addFiles = (incoming: File[]) => {
    if (!incoming.length) return;
    const { accepted, errors } = validateAttachments(files, incoming);
    errors.forEach((msg) => toast.error(msg));
    if (accepted.length) {
      docs.set([...files, ...accepted]);
      toast.success(`Added ${accepted.length} file${accepted.length === 1 ? "" : "s"} to session tray`);
    }
  };

  const previewFile = (file: File) => {
    const url = URL.createObjectURL(file);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const extractToProfile = async (file: File) => {
    setExtracting(file.name);
    try {
      const res = await api.extractResume(file);
      setState((s) => ({
        profile: {
          ...s.profile,
          name: res.name || s.profile.name,
          summary: res.summary || s.profile.summary,
          skills: Array.from(new Set([...s.profile.skills, ...(res.skills ?? [])])),
          interests: Array.from(new Set([...s.profile.interests, ...(res.interests ?? [])])),
          education: res.education?.length
            ? [...s.profile.education, ...res.education.map((title) => ({ id: uid(), title, org: "", start: "", end: "", detail: "" }))]
            : s.profile.education,
          experience: res.past_companies?.length
            ? [...s.profile.experience, ...res.past_companies.map((org) => ({ id: uid(), title: "", org, start: "", end: "", detail: "" }))]
            : s.profile.experience,
        },
      }));
      log("profile", `Extracted resume details from ${file.name}`);
      toast.success("Resume extracted into your Profile — review before saving");
      void navigate({ to: "/profile" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not extract PDF resume.");
    } finally {
      setExtracting(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Documents"
        title="Documents & Attachments"
        description="Stage your resume and supporting files once here. Anything in this tray stays ready to attach on Outreach emails."
        actions={
          <>
            {files.length > 0 && (
              <Button variant="outline" onClick={() => { docs.set([]); toast.success("Cleared staged documents"); }}>
                <Trash2 className="size-4" />Clear all
              </Button>
            )}
            <Button onClick={() => inputRef.current?.click()} className="bg-brand shadow-lift">
              <Upload className="size-4" />Add PDF or DOCX
            </Button>
          </>
        }
      />

      <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-info/30 bg-info/5 p-3.5 text-sm text-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-info" />
        <p className="text-xs leading-relaxed text-muted-foreground">
          Attachments are kept strictly in browser memory (never persisted to the database or disk) and reset on page refresh. Allowed: <strong>.pdf</strong> or <strong>.docx</strong>, max <strong>{formatBytes(MAX_FILE)}</strong> per file and <strong>{formatBytes(MAX_TOTAL)}</strong> total.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              addFiles(Array.from(e.dataTransfer.files ?? []));
            }}
            className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed bg-surface-glow px-6 py-10 text-center transition hover:border-primary/50"
          >
            <Upload className="size-6 text-primary" />
            <span className="text-sm font-medium text-foreground">Drop PDF or DOCX files here, or click to browse</span>
            <span className="text-xs text-muted-foreground">Shared directly with Outreach attachments</span>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx"
              multiple
              hidden
              onChange={(e) => {
                addFiles(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
          </button>

          {files.length === 0 ? (
            <EmptyState
              icon={Paperclip}
              title="No documents staged yet"
              description="Add your resume or portfolio files above so they are ready to attach in Outreach."
              action={<Button variant="outline" asChild><Link to="/outreach">Go to Outreach</Link></Button>}
            />
          ) : (
            <Panel title={`Staged files (${files.length})`}>
              <div className="divide-y">
                {files.map((file, idx) => {
                  const isPdf = file.name.toLowerCase().endsWith(".pdf");
                  const busy = extracting === file.name;
                  return (
                    <div key={`${file.name}-${file.size}-${idx}`} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="grid size-9 shrink-0 place-items-center rounded-lg border bg-muted/40 text-primary">
                          <FileText className="size-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {isPdf ? "PDF" : "DOCX"} · {formatBytes(file.size)}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isPdf && (
                          <Button size="sm" variant="outline" disabled={!!extracting} onClick={() => void extractToProfile(file)}>
                            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                            Extract to Profile
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => previewFile(file)}>
                          <ExternalLink className="size-3.5" />Preview
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Remove ${file.name}`}
                          onClick={() => docs.set(files.filter((_, i) => i !== idx))}
                        >
                          <X className="size-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Panel>
          )}
        </div>

        <div className="space-y-4">
          <Panel title="Attachment quota">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Used</span>
              <span className="font-mono font-medium text-foreground">{formatBytes(totalBytes)} / {formatBytes(MAX_TOTAL)}</span>
            </div>
            <Progress value={pct} className="mt-3" />
            <p className="mt-3 text-xs text-muted-foreground">
              {files.length === 0
                ? "You can attach up to 10 MB total across PDF/DOCX files per test email."
                : `${files.length} file${files.length === 1 ? "" : "s"} ready for Outreach.`}
            </p>
            <Button asChild variant="outline" className="mt-4 w-full">
              <Link to="/outreach">Use in Outreach</Link>
            </Button>
          </Panel>
        </div>
      </div>
    </>
  );
}
