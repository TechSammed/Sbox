import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, FileUp, GraduationCap, Briefcase, FolderGit2, Loader2, Plus, Sparkles, Trash2, Upload, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { PageHeader, Panel } from "@/components/sbox/ui";
import { TagInput } from "@/components/sbox/TagInput";
import { emptyProfile, log, setState, uid, useStore, type Entry, type Profile } from "@/lib/store";
import { extractResume } from "@/lib/resume";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [
    { title: "My Profile — Sbox" }, { name: "description", content: "Your skills, experience and career interests power Sbox matching." },
    { property: "og:title", content: "My Profile — Sbox" }, { property: "og:description", content: "Manage the profile Sbox uses to match you with startups." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ProfilePage,
});

function completeness(p: Profile) {
  const checks = [p.name, p.email, p.headline, p.summary, p.skills.length, p.roles.length, p.industries.length, p.experience.length, p.education.length, p.interests.length];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

function EntryList({ label, icon: Icon, items, onChange }: { label: string; icon: typeof Briefcase; items: Entry[]; onChange: (e: Entry[]) => void }) {
  const set = (id: string, patch: Partial<Entry>) => onChange(items.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  return (
    <Panel title={<span className="flex items-center gap-2"><Icon className="size-4 text-primary" />{label}</span>}
      action={<Button size="sm" variant="ghost" onClick={() => onChange([...items, { id: uid(), title: "", org: "", start: "", end: "", detail: "" }])}><Plus className="size-4" />Add</Button>}>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">No {label.toLowerCase()} yet.</p> : (
        <div className="space-y-4">
          {items.map((e) => (
            <div key={e.id} className="grid gap-2 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
              <Input placeholder="Title / role" value={e.title} onChange={(x) => set(e.id, { title: x.target.value })} />
              <Input placeholder="Organization" value={e.org} onChange={(x) => set(e.id, { org: x.target.value })} />
              <Input placeholder="Start" value={e.start} onChange={(x) => set(e.id, { start: x.target.value })} />
              <div className="flex gap-2">
                <Input placeholder="End" value={e.end} onChange={(x) => set(e.id, { end: x.target.value })} />
                <Button size="icon" variant="ghost" aria-label="Remove" onClick={() => onChange(items.filter((i) => i.id !== e.id))}><Trash2 className="size-4" /></Button>
              </div>
              <Textarea className="sm:col-span-2" rows={2} placeholder="Highlights" value={e.detail} onChange={(x) => set(e.id, { detail: x.target.value })} />
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

const STEPS = ["Upload", "Processing", "Review", "Apply"] as const;

function ResumeExtraction({ onApply }: { onApply: (p: Partial<Profile>) => void }) {
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState<Partial<Profile>>({});
  const input = useRef<HTMLInputElement>(null);

  const start = async (f: File) => {
    setFile(f); setStep(1); setProgress(15);
    const t = setInterval(() => setProgress((p) => Math.min(90, p + 12)), 180);
    const res = await extractResume(f);
    clearInterval(t); setProgress(100);
    setTimeout(() => {
      if (res.status === "ok") { setDraft(res.data); setNote(""); } else { setDraft({}); setNote(res.message); }
      setStep(2);
    }, 300);
  };

  return (
    <Panel title={<span className="flex items-center gap-2"><Wand2 className="size-4 text-primary" />Resume auto-extraction</span>}>
      <ol className="mb-5 flex items-center gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border font-mono text-[10px] transition",
              i < step ? "border-primary bg-primary text-primary-foreground" : i === step ? "border-primary text-primary" : "text-muted-foreground")}>
              {i < step ? <Check className="size-3" /> : i + 1}
            </span>
            <span className={cn("hidden text-xs sm:inline", i === step ? "font-medium text-foreground" : "text-muted-foreground")}>{s}</span>
            {i < STEPS.length - 1 && <span className={cn("h-px flex-1", i < step ? "bg-primary" : "bg-border")} />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <button onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void start(f); }}
          className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed bg-surface-glow px-4 py-10 text-center transition hover:border-primary/50">
          <Upload className="size-6 text-primary" />
          <span className="text-sm font-medium">Drop your resume or click to upload</span>
          <span className="text-xs text-muted-foreground">PDF or DOCX · stays in your browser</span>
          <input ref={input} type="file" accept=".pdf,.docx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void start(f); }} />
        </button>
      )}
      {step === 1 && (
        <div className="space-y-3 py-6">
          <div className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin text-primary" />Reading {file?.name}…</div>
          <Progress value={progress} />
          <div className="space-y-2">{[70, 90, 55].map((w) => <div key={w} className="h-3 rounded ai-shimmer" style={{ width: `${w}%` }} />)}</div>
        </div>
      )}
      {step === 2 && (
        <div className="space-y-4">
          {note && <p className="rounded-lg border border-info/30 bg-info/5 p-3 text-sm text-foreground">{note} Review and fill in the fields below, then apply them to your profile.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label className="mb-1.5 block text-xs">Name</Label><Input value={draft.name ?? ""} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
            <div><Label className="mb-1.5 block text-xs">Headline</Label><Input value={draft.headline ?? ""} onChange={(e) => setDraft({ ...draft, headline: e.target.value })} /></div>
          </div>
          <div><Label className="mb-1.5 block text-xs">Skills</Label><TagInput value={draft.skills ?? []} onChange={(v) => setDraft({ ...draft, skills: v })} placeholder="Add skills" /></div>
          <div><Label className="mb-1.5 block text-xs">Summary</Label><Textarea rows={3} value={draft.summary ?? ""} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} /></div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => { setStep(0); setFile(null); }}>Start over</Button>
            <Button onClick={() => { onApply(draft); setStep(3); }}><Sparkles className="size-4" />Apply to profile</Button>
          </div>
        </div>
      )}
      {step === 3 && (
        <div className="flex flex-col items-center gap-2 py-8 text-center animate-rise">
          <div className="grid size-10 place-items-center rounded-full bg-success/15"><Check className="size-5 text-success" /></div>
          <p className="text-sm font-medium">Applied to your profile</p>
          <Button size="sm" variant="ghost" onClick={() => setStep(0)}><FileUp className="size-4" />Upload another</Button>
        </div>
      )}
    </Panel>
  );
}

function ProfilePage() {
  const saved = useStore((s) => s.profile);
  const [p, setP] = useState<Profile>(emptyProfile);
  useEffect(() => setP(saved), [saved]);
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);
  const pct = completeness(p);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }));
  const save = () => { setState(() => ({ profile: p })); log("profile", "Updated profile"); toast.success("Profile saved"); };

  return (
    <>
      <PageHeader eyebrow="Profile" title="My Profile" description="Sbox uses this profile to rank startups for you and to personalize outreach. It's saved in this browser."
        actions={<>
          {dirty && <span className="text-xs text-warning-foreground">Unsaved changes</span>}
          <Button disabled={!dirty} onClick={save}>Save profile</Button>
        </>} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Panel title="Personal information">
            <div className="grid gap-4 sm:grid-cols-2">
              {([["name", "Full name"], ["email", "Email"], ["headline", "Headline"], ["location", "Location"]] as const).map(([k, l]) => (
                <div key={k}><Label className="mb-1.5 block text-xs">{l}</Label><Input value={p[k]} onChange={(e) => set(k, e.target.value)} /></div>
              ))}
              <div className="sm:col-span-2"><Label className="mb-1.5 block text-xs">Summary</Label><Textarea rows={4} value={p.summary} onChange={(e) => set("summary", e.target.value)} placeholder="A few lines about what you do and what you're looking for." /></div>
            </div>
          </Panel>
          <Panel title="Skills & direction">
            <div className="grid gap-4">
              <div><Label className="mb-1.5 block text-xs">Skills</Label><TagInput value={p.skills} onChange={(v) => set("skills", v)} placeholder="Python, product design, GTM…" /></div>
              <div><Label className="mb-1.5 block text-xs">Preferred roles</Label><TagInput value={p.roles} onChange={(v) => set("roles", v)} placeholder="Founding engineer, PM…" /></div>
              <div><Label className="mb-1.5 block text-xs">Preferred industries</Label><TagInput value={p.industries} onChange={(v) => set("industries", v)} placeholder="Fintech, climate, devtools…" /></div>
              <div><Label className="mb-1.5 block text-xs">Career interests</Label><TagInput value={p.interests} onChange={(v) => set("interests", v)} placeholder="Early stage, remote, AI…" /></div>
            </div>
          </Panel>
          <EntryList label="Experience" icon={Briefcase} items={p.experience} onChange={(v) => set("experience", v)} />
          <EntryList label="Education" icon={GraduationCap} items={p.education} onChange={(v) => set("education", v)} />
          <EntryList label="Projects" icon={FolderGit2} items={p.projects} onChange={(v) => set("projects", v)} />
        </div>
        <div className="space-y-6 lg:sticky lg:top-20 lg:self-start">
          <Panel>
            <div className="flex items-center justify-between"><span className="text-sm font-medium">Profile strength</span><span className="font-mono text-sm text-primary">{pct}%</span></div>
            <Progress value={pct} className="mt-3" />
            <p className="mt-3 text-xs text-muted-foreground">More detail in skills, roles and industries gives sharper matches.</p>
          </Panel>
          <ResumeExtraction onApply={(d) => setP((x) => ({
            ...x, ...Object.fromEntries(Object.entries(d).filter(([, v]) => (Array.isArray(v) ? v.length : v))),
            skills: Array.from(new Set([...x.skills, ...(d.skills ?? [])])),
          }))} />
        </div>
      </div>
    </>
  );
}
