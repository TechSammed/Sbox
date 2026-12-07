import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Building2, Copy, Globe, KanbanSquare, Linkedin, Mail, Sparkles, Star, UserRound, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState, Monogram, Panel, ScoreRing, Verification, fmtRel } from "@/components/sbox/ui";
import { api, resolveLinkedinUrl } from "@/lib/api";
import { addToPipeline, toggleSaved, trackView, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/startup/$startupId")({
  head: () => ({ meta: [
    { title: "Startup workspace — Sbox" }, { name: "description", content: "Research a matched startup, its founder and your outreach." },
    { property: "og:title", content: "Startup workspace — Sbox" }, { property: "og:description", content: "Company overview, founder and match explanation." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: StartupPage,
});

const SKIP = new Set(["startup_id", "id", "_id", "startup_name", "name", "sector", "industry", "stage", "founder_name", "founder", "website", "linkedin", "linkedin_url", "email", "founder_email", "verification_status", "verified", "match_score", "score", "match_reason", "reason", "description", "summary"]);

function StartupPage() {
  const { startupId } = Route.useParams();
  const fromMatches = useStore((s) => s.matches.find((m) => m.id === startupId));
  const saved = useStore((s) => s.saved.includes(startupId));
  const app = useStore((s) => s.apps.find((a) => a.startupId === startupId));
  const q = useQuery({ queryKey: ["startup", startupId], queryFn: () => api.startup(startupId), retry: 1 });
  const s = q.data ? { ...q.data, score: q.data.score ?? fromMatches?.score ?? null, reason: q.data.reason || fromMatches?.reason || "", rank: fromMatches?.rank ?? 0 } : fromMatches;
  useEffect(() => { if (s) trackView(startupId, s.name); }, [startupId, s?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s && q.isPending) return <div className="space-y-4"><Skeleton className="h-28 rounded-xl" /><div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-64 rounded-xl lg:col-span-2" /><Skeleton className="h-64 rounded-xl" /></div></div>;
  if (!s) return <ErrorState message={q.error?.message ?? "Startup not found."} onRetry={() => void q.refetch()} />;

  const extra = Object.entries(s.raw).filter(([k, v]) => !SKIP.has(k) && v !== null && v !== "" && typeof v !== "object");
  const web = s.website && (s.website.startsWith("http") ? s.website : `https://${s.website}`);
  const li = resolveLinkedinUrl(s.linkedin, s.founder, s.name);

  return (
    <>
      <Link to="/discover" className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Back to Discover</Link>
      <section className="mb-6 overflow-hidden rounded-2xl border bg-card shadow-soft">
        <div className="bg-surface-glow p-6 md:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center">
            <Monogram name={s.name} className="size-16 rounded-2xl text-lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-3xl font-semibold tracking-tight">{s.name}</h1>
                {s.rank > 0 && <span className="rounded-full border bg-card px-2 py-0.5 font-mono text-[10px]">RANK #{s.rank}</span>}
                {app && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{app.stage}</span>}
              </div>
              <p className="mt-1 text-muted-foreground">{[s.sector, s.stage].filter(Boolean).join(" · ") || "Sector and stage not provided"}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => toggleSaved(s.id)}><Star className={cn("size-4", saved && "fill-signal text-signal")} />{saved ? "Saved" : "Save"}</Button>
              <Button variant="outline" onClick={() => { addToPipeline(s); toast.success("Tracking in Applications"); }} disabled={!!app}><KanbanSquare className="size-4" />{app ? "Tracking" : "Track"}</Button>
              <Button asChild className="bg-brand"><Link to="/outreach" search={{ startup: s.id }}><Sparkles className="size-4" />Draft outreach</Link></Button>
            </div>
          </div>
        </div>
      </section>

      {q.isError && <div className="mb-6"><ErrorState message={`Showing match data only. ${q.error.message}`} onRetry={() => void q.refetch()} /></div>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Panel title="Why this is a match">
            <div className="flex gap-5">
              <ScoreRing score={s.score} size={72} />
              <p className="text-sm leading-relaxed text-foreground">{s.reason || "The matching engine didn't return a reason for this startup."}</p>
            </div>
          </Panel>
          <Panel title={<span className="flex items-center gap-2"><Building2 className="size-4 text-primary" />Company overview</span>}>
            <p className="text-sm leading-relaxed text-muted-foreground">{s.description || "No description provided."}</p>
            {extra.length > 0 && (
              <dl className="mt-5 grid gap-x-6 gap-y-3 border-t pt-5 sm:grid-cols-2">
                {extra.map(([k, v]) => <div key={k}><dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{k.replace(/_/g, " ")}</dt><dd className="text-sm">{String(v)}</dd></div>)}
              </dl>
            )}
          </Panel>
          <Panel title={<span className="flex items-center gap-2"><Clock className="size-4 text-primary" />Activity</span>}>
            {app?.history.length ? (
              <ol className="relative space-y-4 border-l pl-5">
                {app.history.map((h, i) => <li key={i} className="relative"><span className="absolute -left-[25px] top-1 size-2.5 rounded-full border-2 border-card bg-primary" /><p className="text-sm">{h.text}</p><p className="text-xs text-muted-foreground">{fmtRel(h.at)}</p></li>)}
              </ol>
            ) : <p className="text-sm text-muted-foreground">No activity yet. Track this startup to build a timeline.</p>}
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel title={<span className="flex items-center gap-2"><UserRound className="size-4 text-primary" />Founder</span>}>
            <p className="font-medium">{s.founder || "Not provided"}</p>
            <div className="mt-4 space-y-2 text-sm">
              {s.email && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2">
                  <span className="flex min-w-0 items-center gap-2"><Mail className="size-4 shrink-0 text-muted-foreground" /><span className="truncate">{s.email}</span></span>
                  <button aria-label="Copy email" onClick={() => { void navigator.clipboard.writeText(s.email); toast.success("Copied"); }}><Copy className="size-3.5 text-muted-foreground" /></button>
                </div>
              )}
              <div className="flex items-center justify-between"><span className="text-muted-foreground">Email status</span><Verification value={s.verification} /></div>
            </div>
          </Panel>
          <Panel title="Links">
            <div className="space-y-2">
              {web ? <a href={web} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted"><Globe className="size-4 text-primary" /><span className="truncate">{s.website}</span></a> : null}
              {li ? <a href={li.href} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted"><Linkedin className="size-4 text-primary" />{li.isSearch ? "Search founder on LinkedIn" : "LinkedIn"}</a> : null}
              {!web && !li && <p className="text-sm text-muted-foreground">No links provided.</p>}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
