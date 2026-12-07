import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, ArrowRight, Check, Compass, ExternalLink, GitCompare, LayoutGrid, Linkedin, List, Mail, Search, Sparkles, Star, Globe, KanbanSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState, Monogram, PageHeader, ScoreRing, Verification, fmtRel } from "@/components/sbox/ui";
import { api, resolveLinkedinUrl, type Startup } from "@/lib/api";
import { addToPipeline, log, setState, toggleSaved, useStore } from "@/lib/store";
import { matchPayload } from "@/lib/matching";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/discover")({
  head: () => ({ meta: [
    { title: "Discover startups — Sbox" }, { name: "description", content: "Startups ranked against your profile, with match reasons." },
    { property: "og:title", content: "Discover startups — Sbox" }, { property: "og:description", content: "Ranked startup matches with reasons and founder contacts." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Discover,
});

type Sort = "rank" | "name" | "stage";

function Links({ s }: { s: Startup }) {
  const li = resolveLinkedinUrl(s.linkedin, s.founder, s.name);
  return (
    <div className="flex items-center gap-1">
      {s.website && <a href={s.website.startsWith("http") ? s.website : `https://${s.website}`} target="_blank" rel="noreferrer" aria-label="Website" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><Globe className="size-4" /></a>}
      {li && (
        <a
          href={li.href}
          target="_blank"
          rel="noreferrer"
          aria-label={li.isSearch ? `Search ${s.founder || s.name} on LinkedIn` : "LinkedIn"}
          title={li.isSearch ? "Search founder on LinkedIn (URL not confirmed)" : "Open LinkedIn profile"}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Linkedin className="size-4" />
        </a>
      )}
      {s.email && <button aria-label="Copy email" onClick={() => { void navigator.clipboard.writeText(s.email); toast.success("Email copied"); }} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><Mail className="size-4" /></button>}
    </div>
  );
}

function Discover() {
  const navigate = useNavigate();
  const profile = useStore((s) => s.profile);
  const matches = useStore((s) => s.matches);
  const matchesAt = useStore((s) => s.matchesAt);
  const saved = useStore((s) => s.saved);
  const selectedIds = useStore((s) => s.selectedStartupIds);
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("all");
  const [stage, setStage] = useState("all");
  const [sort, setSort] = useState<Sort>("rank");
  const [view, setView] = useState<"grid" | "table">("table");
  const [onlySaved, setOnlySaved] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [selectionNotice, setSelectionNotice] = useState(false);
  const [preview, setPreview] = useState<Startup | null>(null);

  const run = useMutation({
    mutationFn: () => api.matches(matchPayload(profile)),
    onSuccess: (m) => {
      setState(() => ({ matches: m, matchesAt: new Date().toISOString(), selectedStartupIds: [] }));
      setSelectionNotice(false);
      log("match", `Found ${m.length} matches`);
      toast.success(`${m.length} startups ranked for you`);
    },
  });

  const sectors = useMemo(() => Array.from(new Set(matches.map((m) => m.sector).filter(Boolean))).sort(), [matches]);
  const stages = useMemo(() => Array.from(new Set(matches.map((m) => m.stage).filter(Boolean))).sort(), [matches]);
  const rows = useMemo(() => {
    const t = q.toLowerCase();
    const r = matches.filter((m) =>
      (!t || [m.name, m.sector, m.founder, m.reason].some((x) => x.toLowerCase().includes(t))) &&
      (sector === "all" || m.sector === sector) && (stage === "all" || m.stage === stage) && (!onlySaved || saved.includes(m.id)));
    if (sort === "name") return [...r].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "stage") return [...r].sort((a, b) => a.stage.localeCompare(b.stage));
    return r; // backend order
  }, [matches, q, sector, stage, sort, onlySaved, saved]);
  const toggleSelected = (id: string) => {
    setSelectionNotice(false);
    setState((s) => ({
      selectedStartupIds: s.selectedStartupIds.includes(id)
        ? s.selectedStartupIds.filter((x) => x !== id)
        : [...s.selectedStartupIds, id],
    }));
  };
  const proceed = () => {
    if (selectedIds.length === 0) {
      setSelectionNotice(true);
      toast.error("Select at least one startup to proceed.");
      return;
    }
    void navigate({ to: "/outreach", search: { batch: "1" } });
  };
  const profileThin = !profile.skills.length && !profile.roles.length && !profile.industries.length;

  return (
    <>
      <PageHeader eyebrow="Discover" title="Startups matched to you"
        description={matchesAt ? `Select startups you want to contact, then proceed to generate emails · last run ${fmtRel(matchesAt)}` : "Run matching to rank startups against your profile, then select targets for outreach."}
        actions={<>
          {selectedIds.length > 1 && selectedIds.length <= 3 && <Button variant="outline" onClick={() => setCompareOpen(true)}><GitCompare className="size-4" />Compare {selectedIds.length}</Button>}
          <Button variant="outline" onClick={() => run.mutate()} disabled={run.isPending}>
            <Sparkles className={cn("size-4", run.isPending && "animate-spin")} />{run.isPending ? "Matching…" : matches.length ? "Re-run matching" : "Find matches"}
          </Button>
          {matches.length > 0 && (
            <Button onClick={proceed} className="bg-brand shadow-lift">
              Proceed with selected ({selectedIds.length})<ArrowRight className="size-4" />
            </Button>
          )}
        </>} />

      {selectionNotice && selectedIds.length === 0 && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-sm text-foreground">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
          <p>Select at least one startup below using its checkbox or <strong>Select</strong> button before proceeding.</p>
        </div>
      )}

      {profileThin && <div className="mb-6 rounded-xl border border-info/30 bg-info/5 p-4 text-sm">Your profile has no skills, roles or industries yet. <Link to="/profile" className="font-medium text-primary underline-offset-2 hover:underline">Complete it</Link> for sharper matches.</div>}
      {run.isError && <div className="mb-6"><ErrorState message={run.error.message} onRetry={() => run.mutate()} /></div>}

      {matches.length > 0 && (
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, sector, founder, reason" className="pl-9" /></div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={sector} onValueChange={setSector}><SelectTrigger className="w-40"><SelectValue placeholder="Sector" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All sectors</SelectItem>{sectors.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
            <Select value={stage} onValueChange={setStage}><SelectTrigger className="w-36"><SelectValue placeholder="Stage" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All stages</SelectItem>{stages.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
            <Select value={sort} onValueChange={(v) => setSort(v as Sort)}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="rank">Sbox ranking</SelectItem><SelectItem value="name">Name A–Z</SelectItem><SelectItem value="stage">Stage</SelectItem></SelectContent></Select>
            <Button variant={onlySaved ? "secondary" : "outline"} size="sm" onClick={() => setOnlySaved((v) => !v)}><Star className={cn("size-4", onlySaved && "fill-signal text-signal")} />Saved</Button>
            {selectedIds.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setState(() => ({ selectedStartupIds: [] }))}>Clear ({selectedIds.length})</Button>
            )}
            <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v as "grid" | "table")} variant="outline" size="sm">
              <ToggleGroupItem value="table" aria-label="Table view"><List className="size-4" /></ToggleGroupItem>
              <ToggleGroupItem value="grid" aria-label="Grid view"><LayoutGrid className="size-4" /></ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>
      )}

      {run.isPending && matches.length === 0 ? (
        <div className="space-y-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}</div>
      ) : matches.length === 0 ? (
        <EmptyState icon={Compass} title="No matches yet" description="Sbox ranks startups against your skills, roles and industries. Run matching to see your list."
          action={<Button onClick={() => run.mutate()} disabled={run.isPending}><Sparkles className="size-4" />Find matches</Button>} />
      ) : rows.length === 0 ? (
        <EmptyState icon={Search} title="Nothing fits these filters" description="Try clearing the search or filters." action={<Button variant="outline" onClick={() => { setQ(""); setSector("all"); setStage("all"); setOnlySaved(false); }}>Clear filters</Button>} />
      ) : view === "table" ? (
        <div className="overflow-hidden rounded-xl border bg-card shadow-soft">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr><th className="w-10 px-4 py-3" /><th className="px-2 py-3">#</th><th className="px-4 py-3">Startup</th><th className="px-4 py-3">Founder</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Match</th><th className="px-4 py-3">Why</th><th className="px-4 py-3" /></tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id} className={cn("group border-b last:border-0 transition hover:bg-accent/40", selectedIds.includes(m.id) && "bg-accent/30")}>
                    <td className="px-4 py-3"><Checkbox aria-label={`Select ${m.name}`} checked={selectedIds.includes(m.id)} onCheckedChange={() => toggleSelected(m.id)} /></td>
                    <td className="px-2 py-3 font-mono text-xs text-muted-foreground">{m.rank}</td>
                    <td className="px-4 py-3">
                      <button onClick={() => setPreview(m)} className="flex items-center gap-3 text-left">
                        <Monogram name={m.name} />
                        <span className="min-w-0"><span className="block font-medium text-foreground">{m.name}</span><span className="block text-xs text-muted-foreground">{[m.sector, m.stage].filter(Boolean).join(" · ")}</span></span>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-foreground">{m.founder || "—"}</td>
                    <td className="px-4 py-3"><Verification value={m.verification} /></td>
                    <td className="px-4 py-3"><ScoreRing score={m.score} size={38} /></td>
                    <td className="max-w-xs px-4 py-3"><p className="line-clamp-2 text-xs text-muted-foreground">{m.reason || "—"}</p></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Links s={m} />
                        <button aria-label="Save" onClick={() => toggleSaved(m.id)} className="rounded-md p-1.5 hover:bg-muted"><Star className={cn("size-4", saved.includes(m.id) ? "fill-signal text-signal" : "text-muted-foreground")} /></button>
                        <Button size="sm" variant={selectedIds.includes(m.id) ? "secondary" : "outline"} onClick={() => toggleSelected(m.id)}>
                          {selectedIds.includes(m.id) ? <><Check className="size-3.5" />Selected</> : "Select"}
                        </Button>
                        <Button asChild size="sm" variant="ghost"><Link to="/startup/$startupId" params={{ startupId: m.id }}>Open</Link></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((m) => (
            <article key={m.id} className={cn("group flex flex-col rounded-xl border bg-card p-5 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift", selectedIds.includes(m.id) && "border-primary/60 ring-1 ring-primary/30")}>
              <div className="flex items-start gap-3">
                <Monogram name={m.name} className="size-10" />
                <div className="min-w-0 flex-1"><h3 className="truncate font-semibold">{m.name}</h3><p className="truncate text-xs text-muted-foreground">{[m.sector, m.stage].filter(Boolean).join(" · ") || "—"}</p></div>
                <ScoreRing score={m.score} />
              </div>
              <p className="mt-4 line-clamp-3 flex-1 text-sm text-muted-foreground">{m.reason || "No match reason provided."}</p>
              <div className="mt-4 flex items-center justify-between border-t pt-3">
                <div className="flex items-center gap-2"><span className="font-mono text-[10px] text-muted-foreground">#{m.rank}</span><Verification value={m.verification} /></div>
                <div className="flex items-center gap-1">
                  <Button size="sm" variant={selectedIds.includes(m.id) ? "secondary" : "outline"} onClick={() => toggleSelected(m.id)}>
                    {selectedIds.includes(m.id) ? <><Check className="size-3.5" />Selected</> : "Select"}
                  </Button>
                  <button aria-label="Save" onClick={() => toggleSaved(m.id)} className="rounded-md p-1.5 hover:bg-muted"><Star className={cn("size-4", saved.includes(m.id) ? "fill-signal text-signal" : "text-muted-foreground")} /></button>
                  <Button size="sm" variant="ghost" onClick={() => setPreview(m)}>Preview</Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Sheet open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <SheetContent className="w-full sm:max-w-md">
          {preview && (<>
            <SheetHeader><SheetTitle className="flex items-center gap-3"><Monogram name={preview.name} />{preview.name}</SheetTitle></SheetHeader>
            <div className="space-y-5 px-4">
              <div className="flex items-center gap-4 rounded-xl bg-surface-glow p-4"><ScoreRing score={preview.score} size={56} /><div><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Rank #{preview.rank}</p><p className="text-sm">{[preview.sector, preview.stage].filter(Boolean).join(" · ")}</p></div></div>
              <div><p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Why it matches</p><p className="text-sm leading-relaxed">{preview.reason || "—"}</p></div>
              <div className="grid grid-cols-2 gap-3 text-sm"><div><p className="text-xs text-muted-foreground">Founder</p><p>{preview.founder || "—"}</p></div><div><p className="text-xs text-muted-foreground">Email</p><Verification value={preview.verification} /></div></div>
              <Links s={preview} />
              <div className="flex flex-wrap gap-2">
                <Button asChild><Link to="/startup/$startupId" params={{ startupId: preview.id }}><ExternalLink className="size-4" />Open workspace</Link></Button>
                <Button variant="outline" asChild><Link to="/outreach" search={{ startup: preview.id }}><Mail className="size-4" />Draft outreach</Link></Button>
                <Button variant="ghost" onClick={() => { addToPipeline(preview); toast.success("Added to applications"); }}><KanbanSquare className="size-4" />Track</Button>
              </div>
            </div>
          </>)}
        </SheetContent>
      </Sheet>

      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader><DialogTitle>Compare startups</DialogTitle></DialogHeader>
          <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.min(3, selectedIds.length)}, minmax(0, 1fr))` }}>
            {selectedIds.slice(0, 3).map((id) => matches.find((m) => m.id === id)).filter((m): m is Startup => !!m).map((m) => (
              <div key={m.id} className="space-y-3 rounded-xl border p-4">
                <div className="flex items-center gap-2"><Monogram name={m.name} /><span className="truncate font-semibold">{m.name}</span></div>
                <ScoreRing score={m.score} size={52} />
                {([["Rank", `#${m.rank}`], ["Sector", m.sector], ["Stage", m.stage], ["Founder", m.founder]] as const).map(([k, v]) => (
                  <div key={k}><p className="text-[10px] uppercase tracking-wider text-muted-foreground">{k}</p><p className="text-sm">{v || "—"}</p></div>
                ))}
                <Verification value={m.verification} />
                <p className="text-xs text-muted-foreground">{m.reason}</p>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
