import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PageHeader } from "@/components/sbox/ui";
import { log, setState, uid, useStore, type CalEvent, type EventKind } from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/calendar")({
  head: () => ({ meta: [
    { title: "Calendar — Sbox" }, { name: "description", content: "Deadlines, follow-ups, interviews and reminders." },
    { property: "og:title", content: "Calendar — Sbox" }, { property: "og:description", content: "Your job search calendar." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: CalendarPage,
});

const KINDS: { v: EventKind; label: string; cls: string }[] = [
  { v: "deadline", label: "Deadline", cls: "bg-destructive/10 text-destructive border-destructive/30" },
  { v: "follow-up", label: "Follow-up", cls: "bg-warning/15 text-warning-foreground border-warning/40" },
  { v: "interview", label: "Interview", cls: "bg-primary/10 text-primary border-primary/30" },
  { v: "meeting", label: "Meeting", cls: "bg-info/10 text-info border-info/30" },
  { v: "reminder", label: "Reminder", cls: "bg-muted text-muted-foreground border-border" },
];
const kindCls = (k: EventKind) => KINDS.find((x) => x.v === k)?.cls ?? "";
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function CalendarPage() {
  const events = useStore((s) => s.events);
  const apps = useStore((s) => s.apps);
  const [view, setView] = useState("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [form, setForm] = useState<CalEvent | null>(null);
  const today = ymd(new Date());
  const byDay = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    events.forEach((e) => m.set(e.date, [...(m.get(e.date) ?? []), e]));
    m.forEach((v) => v.sort((a, b) => a.time.localeCompare(b.time)));
    return m;
  }, [events]);

  const days = useMemo(() => {
    if (view === "week") {
      const s = new Date(cursor); s.setDate(s.getDate() - s.getDay());
      return Array.from({ length: 7 }, (_, i) => { const d = new Date(s); d.setDate(s.getDate() + i); return d; });
    }
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const s = new Date(first); s.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(s); d.setDate(s.getDate() + i); return d; });
  }, [cursor, view]);
  const shift = (n: number) => { const d = new Date(cursor); if (view === "week") d.setDate(d.getDate() + 7 * n); else d.setMonth(d.getMonth() + n); setCursor(d); };
  const upcoming = events.filter((e) => e.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const newEvent = (date = today): CalEvent => ({ id: uid(), title: "", date, time: "10:00", kind: "follow-up", startupName: "" });
  const saveEvent = () => {
    if (!form?.title) return;
    setState((s) => ({ events: [...s.events.filter((e) => e.id !== form.id), form] }));
    log("event", `Scheduled ${form.kind}: ${form.title}`);
    setForm(null);
  };

  return (
    <>
      <PageHeader eyebrow="Schedule" title="Calendar" description="Plan follow-ups, interviews and deadlines. Saved in this browser."
        actions={<Button onClick={() => setForm(newEvent())}><Plus className="size-4" />New event</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs value={view} onValueChange={setView}><TabsList><TabsTrigger value="month">Month</TabsTrigger><TabsTrigger value="week">Week</TabsTrigger><TabsTrigger value="upcoming">Upcoming</TabsTrigger></TabsList></Tabs>
        {view !== "upcoming" && (<div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" aria-label="Previous" onClick={() => shift(-1)}><ChevronLeft className="size-4" /></Button>
          <span className="min-w-36 text-center text-sm font-medium">{cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>
          <Button size="icon" variant="ghost" aria-label="Next" onClick={() => shift(1)}><ChevronRight className="size-4" /></Button>
          <Button size="sm" variant="outline" onClick={() => setCursor(new Date())}>Today</Button>
        </div>)}
        <div className="ml-auto hidden flex-wrap gap-1.5 md:flex">{KINDS.map((k) => <span key={k.v} className={cn("rounded-full border px-2 py-0.5 text-[10px]", k.cls)}>{k.label}</span>)}</div>
      </div>
      {view === "upcoming" ? (upcoming.length === 0 ? <EmptyState icon={CalendarDays} title="Nothing scheduled" description="Add a follow-up or interview to keep your search moving." action={<Button onClick={() => setForm(newEvent())}>New event</Button>} /> : (
        <div className="divide-y rounded-xl border bg-card shadow-soft">{upcoming.map((e) => (
          <button key={e.id} onClick={() => setForm(e)} className="flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-muted/50">
            <div className="w-14 text-center"><p className="font-mono text-[10px] uppercase text-muted-foreground">{new Date(e.date + "T00:00").toLocaleDateString(undefined, { month: "short" })}</p><p className="text-xl font-semibold">{new Date(e.date + "T00:00").getDate()}</p></div>
            <div className="min-w-0 flex-1"><p className="truncate font-medium">{e.title}</p><p className="text-xs text-muted-foreground">{e.time}{e.startupName && ` · ${e.startupName}`}</p></div>
            <span className={cn("rounded-full border px-2 py-0.5 text-[10px]", kindCls(e.kind))}>{e.kind}</span>
          </button>))}</div>)) : (
        <div className="overflow-hidden rounded-xl border bg-card shadow-soft">
          <div className="grid grid-cols-7 border-b bg-muted/40">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{d}</div>)}</div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const k = ymd(d); const ev = byDay.get(k) ?? []; const out = view === "month" && d.getMonth() !== cursor.getMonth();
              return (
                <div key={k} onDoubleClick={() => setForm(newEvent(k))} className={cn("group border-b border-r p-1.5", view === "week" ? "min-h-80" : "min-h-28", out && "bg-muted/30")}>
                  <div className="flex items-center justify-between"><span className={cn("grid size-6 place-items-center rounded-full text-xs", k === today ? "bg-primary font-semibold text-primary-foreground" : out ? "text-muted-foreground/60" : "text-foreground")}>{d.getDate()}</span>
                    <button aria-label="Add event" onClick={() => setForm(newEvent(k))} className="opacity-0 transition group-hover:opacity-100 max-md:opacity-100"><Plus className="size-3.5 text-muted-foreground" /></button></div>
                  <div className="mt-1 space-y-1">{ev.slice(0, view === "week" ? 10 : 3).map((e) => <button key={e.id} onClick={() => setForm(e)} className={cn("block w-full truncate rounded border px-1.5 py-0.5 text-left text-[11px]", kindCls(e.kind))}>{e.time} {e.title}</button>)}
                    {view === "month" && ev.length > 3 && <p className="px-1 text-[10px] text-muted-foreground">+{ev.length - 3} more</p>}</div>
                </div>);
            })}
          </div>
        </div>)}
      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{events.some((e) => e.id === form?.id) ? "Edit event" : "New event"}</DialogTitle></DialogHeader>
          {form && (<div className="grid gap-3">
            <div><Label className="mb-1.5 block text-xs">Title</Label><Input autoFocus value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Follow up with founder" /></div>
            <div className="grid grid-cols-2 gap-3"><div><Label className="mb-1.5 block text-xs">Date</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div><div><Label className="mb-1.5 block text-xs">Time</Label><Input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></div></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="mb-1.5 block text-xs">Type</Label><Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v as EventKind })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{KINDS.map((k) => <SelectItem key={k.v} value={k.v}>{k.label}</SelectItem>)}</SelectContent></Select></div>
              <div><Label className="mb-1.5 block text-xs">Startup</Label><Select value={form.startupName || "none"} onValueChange={(v) => setForm({ ...form, startupName: v === "none" ? "" : v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">None</SelectItem>{apps.map((a) => <SelectItem key={a.id} value={a.name}>{a.name}</SelectItem>)}</SelectContent></Select></div>
            </div>
          </div>)}
          <DialogFooter>
            {form && events.some((e) => e.id === form.id) && <Button variant="ghost" className="mr-auto text-destructive" onClick={() => { setState((s) => ({ events: s.events.filter((e) => e.id !== form.id) })); setForm(null); }}><Trash2 className="size-4" />Delete</Button>}
            <Button onClick={saveEvent} disabled={!form?.title}>Save event</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
