import { createFileRoute, Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, CheckCircle2, Copy, Eye, FileText, FlaskConical, Inbox, Loader2, Mail, Paperclip, PenLine, RefreshCw, Save, Send, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { EmptyState, ErrorState, PageHeader, fmtRel } from "@/components/sbox/ui";
import { api, type Outreach } from "@/lib/api";
import { addToPipeline, log, moveApp, setState, useStore } from "@/lib/store";
import { profileToText } from "@/lib/matching";
import { useDocs, docs } from "@/lib/documents";
import { formatBytes, MAX_TOTAL, validateAttachments } from "@/lib/attachments";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/outreach")({
  validateSearch: (s: Record<string, unknown>): { startup?: string; batch?: string } => ({
    ...(typeof s["startup"] === "string" ? { startup: s["startup"] } : {}),
    ...(typeof s["batch"] === "string" ? { batch: s["batch"] } : {}),
  }),
  head: () => ({ meta: [
    { title: "Outreach — Sbox" }, { name: "description", content: "Generate, edit and send personalized founder outreach." },
    { property: "og:title", content: "Outreach — Sbox" }, { property: "og:description", content: "AI-written founder emails you can review and send." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: OutreachPage,
});

interface Draft { id: string; startupId: string; startupName: string; subject: string; body: string; baseSubject: string; baseBody: string }

function OutreachPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const profile = useStore((s) => s.profile);
  const matches = useStore((s) => s.matches);
  const selectedIds = useStore((s) => s.selectedStartupIds);
  const apps = useStore((s) => s.apps);
  const [startupId, setStartupId] = useState(search.startup ?? "");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [batchQueue, setBatchQueue] = useState<Outreach[]>([]);
  const [batchChoice, setBatchChoice] = useState<"ask" | "review" | "done" | null>(null);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const files = useDocs();
  const fileInput = useRef<HTMLInputElement>(null);
  const batchStarted = useRef(false);

  const list = useQuery({ queryKey: ["outreach"], queryFn: api.outreach, retry: 1 });
  const startup = matches.find((m) => m.id === startupId);
  const dirty = !!draft && (draft.subject !== draft.baseSubject || draft.body !== draft.baseBody);
  useBlocker({ shouldBlockFn: () => dirty && !window.confirm("You have unsaved edits. Leave anyway?"), enableBeforeUnload: () => dirty });

  const open = (o: Outreach) => setDraft({ id: o.id, startupId: o.startupId, startupName: o.startupName || matches.find((m) => m.id === o.startupId)?.name || "Startup", subject: o.subject, body: o.body, baseSubject: o.subject, baseBody: o.body });

  const batchGen = useMutation({
    mutationFn: (outreachIds: number[]) =>
      api.generateBatch({
        outreach_ids: outreachIds,
        ...(profileToText(profile) ? { profile_text: profileToText(profile) } : {}),
      }),
    onSuccess: (drafts) => {
      setBatchQueue(drafts);
      setBatchChoice("ask");
      setReviewIdx(0);
      log("outreach", `Generated ${drafts.length} emails in parallel`);
      void qc.invalidateQueries({ queryKey: ["outreach"] });
      toast.success(`Generated ${drafts.length} email draft${drafts.length === 1 ? "" : "s"} in parallel`);
    },
    onError: (e) => toast.error(e.message),
  });

  const sendAll = useMutation({
    mutationFn: async (items: Outreach[]) => {
      return Promise.all(items.map((item) => api.send(item.id, files, profile.email)));
    },
    onSuccess: (_, items) => {
      items.forEach((item) => {
        log("sent", `Sent outreach for ${item.startupName} (test mode)`);
        const st = matches.find((m) => m.id === item.startupId);
        if (st) {
          const a = apps.find((x) => x.startupId === st.id) ?? addToPipeline(st);
          moveApp(a.id, "Contacted");
        }
      });
      setState(() => ({ selectedStartupIds: [] }));
      setBatchChoice("done");
      setDraft(null);
      void qc.invalidateQueries({ queryKey: ["outreach"] });
      toast.success(`Sent ${items.length} email${items.length === 1 ? "" : "s"} to your test inbox (${profile.email || "SENDER_EMAIL"})`);
    },
    onError: (e) => toast.error(e.message),
  });

  const gen = useMutation({
    mutationFn: () => {
      const targetOutreachId =
        startup?.outreachId || list.data?.find((o) => o.startupId === startupId)?.id;
      if (!targetOutreachId) {
        throw new Error("Run matching in Discover first to create an outreach draft ID.");
      }
      const text = profileToText(profile);
      return api.generateEmail({
        outreach_id: Number(targetOutreachId),
        ...(text ? { profile_text: text } : {}),
      });
    },
    onSuccess: (o) => {
      open({ ...o, startupId: o.startupId || startupId, startupName: o.startupName || startup?.name || "" });
      log("outreach", `Generated outreach for ${startup?.name ?? "a startup"}`);
      void qc.invalidateQueries({ queryKey: ["outreach"] });
      toast.success("Draft generated");
    },
    onError: (e) => toast.error(e.message),
  });
  const save = useMutation({
    mutationFn: (d: Draft) => api.updateEmail(d.id, { subject: d.subject, body: d.body }),
    onSuccess: (_, d) => {
      setDraft({ ...d, baseSubject: d.subject, baseBody: d.body });
      setBatchQueue((q) =>
        q.map((item) => (item.id === d.id ? { ...item, subject: d.subject, body: d.body } : item)),
      );
      void qc.invalidateQueries({ queryKey: ["outreach"] });
      toast.success("Edits saved");
    },
    onError: (e) => toast.error(e.message),
  });
  const send = useMutation({
    mutationFn: (d: Draft) => api.send(d.id, files, profile.email),
    onSuccess: (_, d) => {
      log("sent", `Sent outreach for ${d.startupName} (test mode)`);
      const st = matches.find((m) => m.id === d.startupId);
      if (st) { const a = apps.find((x) => x.startupId === st.id) ?? addToPipeline(st); moveApp(a.id, "Contacted"); }
      void qc.invalidateQueries({ queryKey: ["outreach"] });
      toast.success("Sent to your test inbox (SENDER_EMAIL)");
    },
    onError: (e) => toast.error(e.message),
  });

  useEffect(() => { if (search.startup) setStartupId(search.startup); }, [search.startup]);

  useEffect(() => {
    if (search.batch === "1" && !batchStarted.current && selectedIds.length > 0) {
      const targetOutreachIds = selectedIds
        .map((id) => matches.find((m) => m.id === id)?.outreachId)
        .filter((oid): oid is string => !!oid)
        .map((oid) => Number(oid));
      if (targetOutreachIds.length > 0) {
        batchStarted.current = true;
        batchGen.mutate(targetOutreachIds);
        void navigate({ to: "/outreach", search: {}, replace: true });
      }
    }
  }, [search.batch, selectedIds, matches, batchGen, navigate]);

  const words = draft ? draft.body.trim().split(/\s+/).filter(Boolean).length : 0;
  const suggestions = useMemo(() => {
    const n = draft?.startupName || startup?.name || "your team";
    const role = profile.roles[0] ?? "your team";
    return [`Interested in joining ${n}`, `${profile.name || "A builder"} → ${n}: ${role}`, `Quick note about ${n}'s next hire`];
  }, [draft?.startupName, startup?.name, profile.roles, profile.name]);

  const addFiles = (incoming: File[]) => {
    const { accepted, errors } = validateAttachments(files, incoming);
    errors.forEach((e) => toast.error(e));
    if (accepted.length) docs.set([...files, ...accepted]);
  };
  const total = files.reduce((n, f) => n + f.size, 0);

  return (
    <>
      <PageHeader eyebrow="Outreach" title="AI outreach studio" description="Generate a personalized founder email, refine it, then send. Every send in test mode goes to your own SENDER_EMAIL inbox." />
      <div className="mb-6 flex items-start gap-3 rounded-xl border border-signal/40 bg-signal/10 p-4">
        <FlaskConical className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
        <p className="text-sm text-foreground"><span className="font-semibold">Test mode is on.</span> Emails are delivered only to the configured <code className="rounded bg-card px-1 font-mono text-xs">SENDER_EMAIL</code> — founders won't receive anything. There's no recipient field by design.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <div className="rounded-xl border bg-card p-4 shadow-soft">
            <p className="mb-2 text-xs font-medium text-muted-foreground">New draft for</p>
            {matches.length ? (
              <Select value={startupId} onValueChange={setStartupId}>
                <SelectTrigger><SelectValue placeholder="Choose a matched startup" /></SelectTrigger>
                <SelectContent>{matches.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent>
              </Select>
            ) : <p className="text-sm text-muted-foreground">Run matching in <Link to="/discover" className="text-primary hover:underline">Discover</Link> first.</p>}
            <Button className="mt-3 w-full bg-brand" disabled={!startupId || gen.isPending} onClick={() => (dirty ? setConfirmRegen(true) : gen.mutate())}>
              {gen.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}{gen.isPending ? "Writing…" : "Generate email"}
            </Button>
          </div>
          <div className="rounded-xl border bg-card shadow-soft">
            <div className="flex items-center justify-between border-b px-4 py-3"><span className="text-sm font-semibold">Outreach history</span>
              <button aria-label="Refresh" onClick={() => void list.refetch()}><RefreshCw className={cn("size-3.5 text-muted-foreground", list.isFetching && "animate-spin")} /></button></div>
            <div className="max-h-[480px] overflow-y-auto p-2">
              {list.isPending ? <div className="space-y-2 p-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
                : list.isError ? <div className="p-2"><ErrorState message={list.error.message} onRetry={() => void list.refetch()} /></div>
                : list.data.length === 0 ? <p className="p-4 text-center text-sm text-muted-foreground">No outreach yet.</p>
                : list.data.map((o) => (
                  <button key={o.id} onClick={() => open(o)} className={cn("w-full rounded-lg px-3 py-2.5 text-left transition hover:bg-muted", draft?.id === o.id && "bg-accent")}>
                    <div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium">{o.startupName || matches.find((m) => m.id === o.startupId)?.name || "Outreach"}</span><span className="shrink-0 rounded-full bg-muted px-1.5 text-[10px] uppercase text-muted-foreground">{o.status}</span></div>
                    <p className="truncate text-xs text-muted-foreground">{o.subject || "(no subject)"}{o.createdAt && ` · ${fmtRel(o.createdAt)}`}</p>
                  </button>
                ))}
            </div>
          </div>
        </aside>

        <section className="min-w-0">
          {batchGen.isPending ? (
            <div className="rounded-xl border bg-card p-6 shadow-soft">
              <div className="mb-4 flex items-center gap-2 text-sm text-primary">
                <Sparkles className="size-4 animate-pulse" />
                Generating {selectedIds.length} personalized email{selectedIds.length === 1 ? "" : "s"} in parallel…
              </div>
              <div className="space-y-3">{[40, 100, 92, 96, 70, 85].map((w, i) => <div key={i} className="h-3.5 rounded ai-shimmer" style={{ width: `${w}%` }} />)}</div>
            </div>
          ) : batchChoice === "ask" && batchQueue.length > 0 ? (
            <div className="rounded-xl border bg-card p-6 shadow-soft space-y-5">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-primary">{batchQueue.length} Drafts Ready</p>
                <h2 className="mt-1 text-xl font-semibold text-foreground">Do you want to review each email before sending, or send all now?</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  All {batchQueue.length} email{batchQueue.length === 1 ? "" : "s"} were generated concurrently for: {batchQueue.map((b) => b.startupName).join(", ")}.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    const first = batchQueue[0];
                    if (!first) return;
                    setBatchChoice("review");
                    setReviewIdx(0);
                    open(first);
                    setStartupId(first.startupId);
                  }}
                >
                  <PenLine className="size-4" />Review each email
                </Button>
                <Button
                  className="bg-brand shadow-lift"
                  disabled={sendAll.isPending}
                  onClick={() => sendAll.mutate(batchQueue)}
                >
                  {sendAll.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  {sendAll.isPending ? "Sending all…" : `Send all now (${batchQueue.length})`}
                </Button>
              </div>
            </div>
          ) : batchChoice === "done" ? (
            <div className="rounded-xl border bg-card p-6 shadow-soft space-y-4">
              <div className="flex items-center gap-2 text-success">
                <CheckCircle2 className="size-5" />
                <h2 className="text-lg font-semibold text-foreground">All {batchQueue.length} outreach email{batchQueue.length === 1 ? "" : "s"} sent (test mode)</h2>
              </div>
              <p className="text-sm text-muted-foreground">
                Delivered to <code className="rounded bg-muted px-1 font-mono text-xs">SENDER_EMAIL</code> with <code className="rounded bg-muted px-1 font-mono text-xs">Reply-To: {profile.email || "SENDER_EMAIL"}</code>. All statuses are updated in the Outreach tracker on the left.
              </p>
            </div>
          ) : gen.isPending && !draft ? (
            <div className="rounded-xl border bg-card p-6 shadow-soft"><div className="mb-4 flex items-center gap-2 text-sm text-primary"><Sparkles className="size-4 animate-pulse" />Writing a personalized email…</div>
              <div className="space-y-3">{[40, 100, 92, 96, 70, 85].map((w, i) => <div key={i} className="h-3.5 rounded ai-shimmer" style={{ width: `${w}%` }} />)}</div></div>
          ) : !draft ? (
            <EmptyState icon={Inbox} title="No draft open" description="Pick a startup and generate an email, or open one from your history." />
          ) : (
            <div className="rounded-xl border bg-card shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
                <div className="flex min-w-0 items-center gap-2"><Mail className="size-4 text-primary" /><span className="truncate text-sm font-semibold">To the founder of {draft.startupName}</span>
                  <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", dirty ? "bg-warning/20 text-warning-foreground" : "bg-success/10 text-success")}>{dirty ? "Unsaved edits" : "Saved"}</span>
                  {batchChoice === "review" && batchQueue.length > 1 && (
                    <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                      Draft {reviewIdx + 1} of {batchQueue.length}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {batchChoice === "review" && batchQueue.length > 1 && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={reviewIdx === 0}
                        onClick={() => {
                          const next = reviewIdx - 1;
                          const item = batchQueue[next];
                          if (!item) return;
                          setReviewIdx(next);
                          open(item);
                          setStartupId(item.startupId);
                        }}
                      >
                        <ArrowLeft className="size-4" />Prev
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={reviewIdx >= batchQueue.length - 1}
                        onClick={() => {
                          const next = reviewIdx + 1;
                          const item = batchQueue[next];
                          if (!item) return;
                          setReviewIdx(next);
                          open(item);
                          setStartupId(item.startupId);
                        }}
                      >
                        Next<ArrowRight className="size-4" />
                      </Button>
                    </>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => { void navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${draft.body}`); toast.success("Copied to clipboard"); }}><Copy className="size-4" />Copy</Button>
                  <Button size="sm" variant="ghost" disabled={gen.isPending} onClick={() => (dirty ? setConfirmRegen(true) : gen.mutate())}><RefreshCw className={cn("size-4", gen.isPending && "animate-spin")} />Regenerate</Button>
                  <Button size="sm" variant="outline" disabled={!dirty || save.isPending} onClick={() => save.mutate(draft)}><Save className="size-4" />Save</Button>
                </div>
              </div>
              <Tabs defaultValue="edit" className="p-5">
                <TabsList><TabsTrigger value="edit"><PenLine className="size-3.5" />Edit</TabsTrigger><TabsTrigger value="preview"><Eye className="size-3.5" />Preview</TabsTrigger></TabsList>
                <TabsContent value="edit" className="mt-4 space-y-4">
                  <div>
                    <Input value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} placeholder="Subject" className="text-base font-medium" />
                    <div className="mt-2 flex flex-wrap gap-1.5">{suggestions.map((s) => <button key={s} onClick={() => setDraft({ ...draft, subject: s })} className="rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground transition hover:border-primary/50 hover:text-foreground">{s}</button>)}</div>
                  </div>
                  <Textarea value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} rows={16} className="font-[450] leading-relaxed" />
                  <p className="text-right font-mono text-[11px] text-muted-foreground">{words} words · {draft.body.length} characters</p>
                </TabsContent>
                <TabsContent value="preview" className="mt-4">
                  <div className="rounded-xl border bg-background p-6">
                    <p className="text-xs text-muted-foreground">To: <span className="font-mono">SENDER_EMAIL</span> (test mode)</p>
                    <h3 className="mt-3 text-lg font-semibold">{draft.subject || "(no subject)"}</h3>
                    <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed">{draft.body}</div>
                    {files.length > 0 && <div className="mt-6 flex flex-wrap gap-2 border-t pt-4">{files.map((f) => <span key={f.name} className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs"><FileText className="size-3.5" />{f.name}</span>)}</div>}
                  </div>
                </TabsContent>
              </Tabs>
              <div className="border-t p-5">
                <div className="mb-3 flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-medium"><Paperclip className="size-4" />Attachments</span><span className="font-mono text-[11px] text-muted-foreground">{formatBytes(total)} / {formatBytes(MAX_TOTAL)}</span></div>
                <div className="flex flex-wrap gap-2">
                  {files.map((f) => (
                    <span key={f.name + f.size} className="inline-flex items-center gap-2 rounded-lg border bg-muted/40 px-2.5 py-1.5 text-xs">
                      <FileText className="size-3.5 text-primary" />{f.name}<span className="text-muted-foreground">{formatBytes(f.size)}</span>
                      <button aria-label={`Remove ${f.name}`} onClick={() => docs.set(files.filter((x) => x !== f))}><X className="size-3" /></button>
                    </span>
                  ))}
                  <button onClick={() => fileInput.current?.click()} className="rounded-lg border border-dashed px-3 py-1.5 text-xs text-muted-foreground hover:border-primary/50 hover:text-foreground">+ Add PDF or DOCX</button>
                  <input ref={fileInput} type="file" accept=".pdf,.docx" multiple hidden onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">Max 5 MB per file, 10 MB total. Files stay in this browser tab and aren't stored.</p>
                <div className="mt-5 flex justify-end">
                  <Button onClick={() => setConfirmSend(true)} disabled={send.isPending || dirty} className="bg-brand shadow-lift">
                    {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Send test email
                  </Button>
                </div>
                {dirty && <p className="mt-2 text-right text-[11px] text-warning-foreground">Save your edits before sending.</p>}
              </div>
            </div>
          )}
        </section>
      </div>

      <AlertDialog open={confirmRegen} onOpenChange={setConfirmRegen}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Replace your edits?</AlertDialogTitle><AlertDialogDescription>Generating a new email discards the unsaved changes in this draft.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep editing</AlertDialogCancel><AlertDialogAction onClick={() => gen.mutate()}>Regenerate</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={confirmSend} onOpenChange={setConfirmSend}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Send in test mode</AlertDialogTitle><AlertDialogDescription>This email goes only to the configured SENDER_EMAIL inbox, with {files.length} attachment{files.length === 1 ? "" : "s"}. The founder won't receive it.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => draft && send.mutate(draft)}>Send</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </>
  );
}
