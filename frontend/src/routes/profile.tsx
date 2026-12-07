import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, ArrowRight, Check, FileUp, GraduationCap, Briefcase, FolderGit2, Loader2, Plus, Sparkles, Trash2, Upload, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { PageHeader, Panel } from "@/components/sbox/ui";
import { TagInput } from "@/components/sbox/TagInput";
import { api } from "@/lib/api";
import { profileToText } from "@/lib/matching";
import { emptyProfile, isProfileComplete, log, setState, uid, useStore, validateProfile, type Entry, type Profile } from "@/lib/store";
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
  const checks = [p.name, p.contact, p.email, p.headline, p.summary, p.skills.length, p.roles.length, p.industries.length, p.experience.length, p.education.length, p.interests.length];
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
    }, 150);
  };

  return (
    <Panel className="min-w-0 overflow-hidden" title={<span className="flex items-center gap-2"><Wand2 className="size-4 text-primary" />Resume auto-extraction</span>}>
      <ol className="mb-5 grid grid-cols-4 gap-1">
        {STEPS.map((s, i) => (
          <li key={s} className="flex min-w-0 flex-col items-center gap-1 text-center">
            <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border font-mono text-[10px] transition",
              i < step ? "border-primary bg-primary text-primary-foreground" : i === step ? "border-primary text-primary" : "text-muted-foreground")}>
              {i < step ? <Check className="size-3" /> : i + 1}
            </span>
            <span className={cn("truncate text-[11px]", i === step ? "font-medium text-foreground" : "text-muted-foreground")}>{s}</span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <button onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void start(f); }}
          className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed bg-surface-glow px-4 py-10 text-center transition hover:border-primary/50">
          <Upload className="size-6 text-primary" />
          <span className="text-sm font-medium">Drop your PDF resume or click to upload</span>
          <span className="text-xs text-muted-foreground">PDF only · max 5 MB</span>
          <input ref={input} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void start(f); }} />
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
        <div className="min-w-0 space-y-3.5">
          {note && <p className="rounded-lg border border-info/30 bg-info/5 p-3 text-sm text-foreground">{note} Review and fill in the fields below, then apply them to your profile.</p>}
          <div className="min-w-0">
            <Label className="mb-1.5 block text-xs">Name</Label>
            <Input value={draft.name ?? ""} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <div className="min-w-0">
            <Label className="mb-1.5 block text-xs">Summary</Label>
            <Textarea rows={3} value={draft.summary ?? ""} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} placeholder="Extracted or AI-generated summary" />
          </div>
          <div className="min-w-0">
            <Label className="mb-1.5 block text-xs">Skills</Label>
            <TagInput value={draft.skills ?? []} onChange={(v) => setDraft({ ...draft, skills: v })} placeholder="Add skills" />
          </div>
          <div className="min-w-0">
            <Label className="mb-1.5 block text-xs">Interests</Label>
            <TagInput value={draft.interests ?? []} onChange={(v) => setDraft({ ...draft, interests: v })} placeholder="Add interests" />
          </div>
          <div className="min-w-0">
            <Label className="mb-1.5 block text-xs">Past companies</Label>
            <Input
              value={(draft.experience ?? []).map((e) => e.org || e.title).filter(Boolean).join(", ")}
              onChange={(e) => setDraft({
                ...draft,
                experience: e.target.value.split(",").map((v) => v.trim()).filter(Boolean).map((org) => ({ id: uid(), title: "", org, start: "", end: "", detail: "" })),
              })}
              placeholder="Comma-separated companies/roles"
            />
          </div>
          <div className="min-w-0">
            <Label className="mb-1.5 block text-xs">Education</Label>
            <Input
              value={(draft.education ?? []).map((e) => e.title || e.org).filter(Boolean).join(", ")}
              onChange={(e) => setDraft({
                ...draft,
                education: e.target.value.split(",").map((v) => v.trim()).filter(Boolean).map((title) => ({ id: uid(), title, org: "", start: "", end: "", detail: "" })),
              })}
              placeholder="Comma-separated degrees/institutions"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button size="sm" variant="ghost" onClick={() => { setStep(0); setFile(null); }}>Start over</Button>
            <Button size="sm" onClick={() => { onApply(draft); setStep(3); }}><Sparkles className="size-4" />Apply to profile</Button>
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
  const navigate = useNavigate();
  const saved = useStore((s) => s.profile);
  const [p, setP] = useState<Profile>(emptyProfile);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => setP(saved), [saved]);
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);
  const pct = completeness(p);
  const fieldErrors = validateProfile(p);
  const valid = isProfileComplete(p);
  const savedValid = isProfileComplete(saved);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }));

  const handleSave = async (goNext: boolean) => {
    setTouched(true);
    if (!valid) {
      toast.error("Please complete all required profile fields.");
      return;
    }
    setSaving(true);
    try {
      const res = await api.submitProfile({
        name: p.name.trim(),
        contact: p.contact.trim(),
        email: p.email.trim(),
        profile_text: profileToText(p),
      });
      const updated: Profile = {
        ...p,
        name: res.name,
        contact: res.contact,
        email: res.email,
        submittedAt: res.submitted_at,
      };
      setP(updated);
      setState(() => ({ profile: updated }));
      log("profile", "Updated profile");
      toast.success("Profile saved");
      if (goNext) void navigate({ to: "/discover" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader eyebrow="Profile" title="My Profile" description="Sbox uses this profile to rank startups for you and to personalize outreach. Required fields must be completed before proceeding."
        actions={<>
          {dirty && <span className="text-xs text-warning-foreground">Unsaved changes</span>}
          <Button variant="outline" disabled={saving || (!dirty && valid)} onClick={() => void handleSave(false)}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}Save profile
          </Button>
          <Button disabled={saving || !valid} onClick={() => void handleSave(true)} className="bg-brand shadow-lift">
            Continue to Discover<ArrowRight className="size-4" />
          </Button>
        </>} />

      {!valid && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-sm text-foreground">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
          <div>
            <p className="font-medium">Complete required fields to continue</p>
            <p className="text-xs text-muted-foreground">
              Next steps are locked until Full name, Contact (phone), and a valid Email are filled in and saved.
            </p>
          </div>
        </div>
      )}

      {!savedValid && valid && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-info/40 bg-info/10 p-3.5 text-sm text-foreground">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-info" />
          <p className="text-xs">Click <strong>Continue to Discover</strong> (or <strong>Save profile</strong>) to unlock the next steps.</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Panel title="Personal information">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label className="mb-1.5 block text-xs">Full name <span className="text-destructive">*</span></Label>
                <Input value={p.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Rohan Verma" aria-invalid={!!fieldErrors.name && touched} />
                {(touched || p.name !== "") && fieldErrors.name && <p className="mt-1 text-xs text-destructive">{fieldErrors.name}</p>}
              </div>
              <div>
                <Label className="mb-1.5 block text-xs">Contact (phone) <span className="text-destructive">*</span></Label>
                <Input value={p.contact} onChange={(e) => set("contact", e.target.value)} placeholder="e.g. +91 98765 43210" aria-invalid={!!fieldErrors.contact && touched} />
                {(touched || p.contact !== "") && fieldErrors.contact && <p className="mt-1 text-xs text-destructive">{fieldErrors.contact}</p>}
              </div>
              <div>
                <Label className="mb-1.5 block text-xs">Email <span className="text-destructive">*</span></Label>
                <Input type="email" value={p.email} onChange={(e) => set("email", e.target.value)} placeholder="e.g. rohan@example.com" aria-invalid={!!fieldErrors.email && touched} />
                {(touched || p.email !== "") && fieldErrors.email && <p className="mt-1 text-xs text-destructive">{fieldErrors.email}</p>}
                <p className="mt-1 text-[11px] text-muted-foreground">Emails will be sent with replies directed to this address.</p>
              </div>
              <div>
                <Label className="mb-1.5 block text-xs">Headline</Label>
                <Input value={p.headline} onChange={(e) => set("headline", e.target.value)} placeholder="e.g. Final-year CS student · ML & Backend" />
              </div>
              <div className="sm:col-span-2">
                <Label className="mb-1.5 block text-xs">Location</Label>
                <Input value={p.location} onChange={(e) => set("location", e.target.value)} placeholder="e.g. Bengaluru, India" />
              </div>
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
            ...x,
            name: d.name || x.name,
            summary: d.summary || x.summary,
            skills: Array.from(new Set([...x.skills, ...(d.skills ?? [])])),
            interests: Array.from(new Set([...x.interests, ...(d.interests ?? [])])),
            education: d.education?.length ? [...x.education, ...d.education] : x.education,
            experience: d.experience?.length ? [...x.experience, ...d.experience] : x.experience,
          }))} />
        </div>
      </div>
    </>
  );
}
