import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Flag, KanbanSquare, Search, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, Monogram, PageHeader, fmtRel, scorePct } from "@/components/sbox/ui";
import { TagInput } from "@/components/sbox/TagInput";
import { STAGES, moveApp, setState, updateApp, useStore, type Priority, type Stage } from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/applications")({
  head: () => ({ meta: [
    { title: "Applications — Sbox" }, { name: "description", content: "Your startup application pipeline from saved to offer." },
    { property: "og:title", content: "Applications — Sbox" }, { property: "og:description", content: "Track every startup application on one board." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Applications,
});

const PRI: Record<Priority, string> = { high: "text-destructive", medium: "text-warning", low: "text-muted-foreground" };

function Applications() {
  const apps = useStore((s) => s.apps);
  const [q, setQ] = useState("");
  const [pri, setPri] = useState("all");
  const [over, setOver] = useState<Stage | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = apps.find((a) => a.id === openId);
  const filtered = useMemo(() => apps.filter((a) =>
    (!q || [a.name, a.sector, ...a.tags].some((x) => x.toLowerCase().includes(q.toLowerCase()))) && (pri === "all" || a.priority === pri)), [apps, q, pri]);

  return (
    <>
      <PageHeader eyebrow="Pipeline" title="Applications" description="Drag cards between stages. The board is saved in this browser until the backend supports application tracking." />
      {apps.length === 0 ? (
        <EmptyState icon={KanbanSquare} title="Your pipeline is empty" description="Track startups from Discover or a startup page to start your board." action={<Button asChild><Link to="/discover">Go to Discover</Link></Button>} />
      ) : (<>
        <div className="mb-5 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search startups or tags" className="pl-9" /></div>
          <Select value={pri} onValueChange={setPri}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All priorities</SelectItem><SelectItem value="high">High</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="low">Low</SelectItem></SelectContent></Select>
        </div>
        <div className="-mx-4 overflow-x-auto px-4 pb-4">
          <div className="flex gap-3" style={{ minWidth: STAGES.length * 252 }}>
            {STAGES.map((stage) => {
              const col = filtered.filter((a) => a.stage === stage);
              return (
                <div key={stage} onDragOver={(e) => { e.preventDefault(); setOver(stage); }} onDragLeave={() => setOver(null)}
                  onDrop={(e) => { e.preventDefault(); setOver(null); moveApp(e.dataTransfer.getData("text/plain"), stage); }}
                  className={cn("flex w-60 shrink-0 flex-col rounded-xl border bg-muted/40 p-2 transition", over === stage && "border-primary bg-accent")}>
                  <div className="flex items-center justify-between px-2 py-2"><span className="text-xs font-semibold">{stage}</span><span className="rounded-full bg-card px-1.5 font-mono text-[10px] text-muted-foreground">{col.length}</span></div>
                  <div className="flex min-h-24 flex-col gap-2">
                    {col.map((a) => (
                      <button key={a.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", a.id)} onClick={() => setOpenId(a.id)}
                        className="cursor-grab rounded-lg border bg-card p-3 text-left shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift active:cursor-grabbing">
                        <div className="flex items-center gap-2"><Monogram name={a.name} className="size-7 text-[10px]" /><span className="min-w-0 flex-1 truncate text-sm font-medium">{a.name}</span><Flag className={cn("size-3.5 shrink-0", PRI[a.priority])} /></div>
                        <div className="mt-2 flex flex-wrap gap-1">{a.tags.slice(0, 3).map((t) => <span key={t} className="rounded bg-accent px-1.5 text-[10px] text-accent-foreground">{t}</span>)}</div>
                        <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground"><span>{a.sector}</span><span>{scorePct(a.score) !== null ? `${Math.round(scorePct(a.score) ?? 0)} match · ` : ""}{fmtRel(a.updatedAt)}</span></div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </>)}
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {open && (<>
            <SheetHeader><SheetTitle className="flex items-center gap-3"><Monogram name={open.name} />{open.name}</SheetTitle></SheetHeader>
            <div className="space-y-5 px-4 pb-6">
              <div className="grid grid-cols-2 gap-3">
                <Select value={open.stage} onValueChange={(v) => moveApp(open.id, v as Stage)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{STAGES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
                <Select value={open.priority} onValueChange={(v) => updateApp(open.id, { priority: v as Priority })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="high">High priority</SelectItem><SelectItem value="medium">Medium priority</SelectItem><SelectItem value="low">Low priority</SelectItem></SelectContent></Select>
              </div>
              <div><p className="mb-1.5 text-xs text-muted-foreground">Tags</p><TagInput value={open.tags} onChange={(t) => updateApp(open.id, { tags: t })} placeholder="remote, referral…" /></div>
              <div><p className="mb-1.5 text-xs text-muted-foreground">Notes</p><Textarea rows={5} defaultValue={open.notes} onBlur={(e) => e.target.value !== open.notes && updateApp(open.id, { notes: e.target.value }, "Updated notes")} /></div>
              <div className="flex gap-2">
                <Button asChild size="sm" variant="outline"><Link to="/startup/$startupId" params={{ startupId: open.startupId }}>Open startup</Link></Button>
                <Button asChild size="sm" variant="outline"><Link to="/outreach" search={{ startup: open.startupId }}>Outreach</Link></Button>
                <Button size="sm" variant="ghost" className="ml-auto text-destructive" onClick={() => { setState((s) => ({ apps: s.apps.filter((a) => a.id !== open.id) })); setOpenId(null); }}><Trash2 className="size-4" /></Button>
              </div>
              <div><p className="mb-3 text-xs font-medium text-muted-foreground">Activity</p>
                <ol className="space-y-3 border-l pl-4">{open.history.map((h, i) => <li key={i} className="relative text-sm"><span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-primary" />{h.text}<span className="ml-2 text-xs text-muted-foreground">{fmtRel(h.at)}</span></li>)}</ol></div>
            </div>
          </>)}
        </SheetContent>
      </Sheet>
    </>
  );
}
