import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, ArrowRight, Check, GraduationCap, Briefcase, FolderGit2, Loader2, Plus, Trash2, Upload, Wand2 } from "lucide-react";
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
import { extractResume, mergeExtractedProfile } from "@/lib/resume";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [
    { title: "My Profile — Sbox" }, { name: "description", content: "Your skills, experience and career interests power Sbox matching." },
    { property: "og:title", content: "My Profile — Sbox" }, { property: "og:description", content: "Manage the profile Sbox uses to match you with startups." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ProfilePage,
});

function completeness(p: Profile) {
  const checks = [p.name, p.contact, p.email, p.headline, p.summary, p.skills.length, p.roles.length, p.industries.length, p.experience.length, p.education.length, p.projects.length, p.interests.length];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

function hasAnyProfileContent(p: Profile) {
  return Boolean(
    p.name.trim() ||
      p.contact.trim() ||
      p.email.trim() ||
      p.headline.trim() ||
      p.location.trim() ||
      p.summary.trim() ||
      p.skills.length ||
      p.roles.length ||
      p.industries.length ||
      p.interests.length ||
      p.experience.length ||
      p.education.length ||
      p.projects.length,
  );
}

function EntryEditorFields({
  items,
  onChange,
  emptyText,
  titlePlaceholder = "Title / role",
  orgPlaceholder = "Organization",
}: {
  items: Entry[];
  onChange: (e: Entry[]) => void;
  emptyText: string;
  titlePlaceholder?: string;
  orgPlaceholder?: string;
}) {
  const set = (id: string, patch: Partial<Entry>) => onChange(items.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <div className="space-y-3">
      {items.map((e) => (
        <div key={e.id} className="grid gap-2 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
          <Input placeholder={titlePlaceholder} value={e.title} onChange={(x) => set(e.id, { title: x.target.value })} />
          <Input placeholder={orgPlaceholder} value={e.org} onChange={(x) => set(e.id, { org: x.target.value })} />
          <Input placeholder="Start" value={e.start} onChange={(x) => set(e.id, { start: x.target.value })} />
          <div className="flex gap-2">
            <Input placeholder="End" value={e.end} onChange={(x) => set(e.id, { end: x.target.value })} />
            <Button size="icon" variant="ghost" aria-label="Remove" onClick={() => onChange(items.filter((i) => i.id !== e.id))}><Trash2 className="size-4" /></Button>
          </div>
          <Textarea className="sm:col-span-2" rows={2} placeholder="Highlights" value={e.detail} onChange={(x) => set(e.id, { detail: x.target.value })} />
        </div>
      ))}
    </div>
  );
}

function EntryList({ label, icon: Icon, items, onChange }: { label: string; icon: typeof Briefcase; items: Entry[]; onChange: (e: Entry[]) => void }) {
  return (
    <Panel title={<span className="flex items-center gap-2"><Icon className="size-4 text-primary" />{label}</span>}
      action={<Button size="sm" variant="ghost" onClick={() => onChange([...items, { id: uid(), title: "", org: "", start: "", end: "", detail: "" }])}><Plus className="size-4" />Add</Button>}>
      <EntryEditorFields items={items} onChange={onChange} emptyText={`No ${label.toLowerCase()} yet.`} />
    </Panel>
  );
}

function ResumeUploadBar({
  resetToken,
  onExtracted,
}: {
  resetToken: number;
  onExtracted: (p: Partial<Profile>) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fileName, setFileName] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setStatus(null);
    setFileName("");
    setProgress(0);
  }, [resetToken]);

  const start = async (f: File) => {
    setBusy(true);
    setFileName(f.name);
    setStatus(null);
    setProgress(20);
    const t = setInterval(() => setProgress((val) => Math.min(90, val + 14)), 180);
    const res = await extractResume(f);
    clearInterval(t);
    setProgress(100);
    setBusy(false);

    if (res.status === "ok") {
      onExtracted(res.data);
      setStatus({ ok: true, text: `Filled fields from ${f.name} — review below and click Save profile.` });
      log("profile", `Auto-filled profile from ${f.name}`);
      toast.success(`Extracted profile from ${f.name}`);
    } else {
      setStatus({ ok: false, text: res.message });
      toast.error(res.message);
    }
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        if (f && !busy) void start(f);
      }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed bg-surface-glow px-4 py-3.5 shadow-card"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="grid size-9 shrink-0 place-items-center rounded-lg border bg-background text-primary">
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : status?.ok ? (
            <Check className="size-4 text-success" />
          ) : status && !status.ok ? (
            <AlertCircle className="size-4 text-destructive" />
          ) : (
            <Wand2 className="size-4" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">
            {busy ? `Extracting ${fileName}…` : "Auto-fill from PDF resume"}
          </p>
          {busy ? (
            <Progress value={progress} className="mt-1.5 h-1.5 max-w-xs" />
          ) : (
            <p className={status && !status.ok ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
              {status ? status.text : "Drop a PDF here or upload to extract contact, skills, roles, experience & projects (max 5 MB)."}
            </p>
          )}
        </div>
      </div>
      <div className="shrink-0">
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
          <Upload className="size-3.5" />
          {busy ? "Extracting…" : "Upload PDF"}
        </Button>
        <input
          ref={input}
          type="file"
          accept=".pdf,application/pdf"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void start(f);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

function ProfilePage() {
  const navigate = useNavigate();
  const saved = useStore((s) => s.profile);
  const [p, setP] = useState<Profile>(emptyProfile);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetToken, setResetToken] = useState(0);
  useEffect(() => setP(saved), [saved]);
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);
  const pct = completeness(p);
  const fieldErrors = validateProfile(p);
  const valid = isProfileComplete(p);
  const savedValid = isProfileComplete(saved);
  const canDeleteAll = hasAnyProfileContent(p) || hasAnyProfileContent(saved);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }));

  const handleDeleteAll = () => {
    setP(emptyProfile);
    setTouched(false);
    setResetToken((n) => n + 1);
    setState(() => ({ profile: emptyProfile, matches: [], matchesAt: "" }));
    log("profile", "Cleared all profile fields");
    toast.success("Deleted all profile data — upload a new resume or enter details fresh");
  };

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
          <Button
            variant="outline"
            disabled={saving || !canDeleteAll}
            onClick={handleDeleteAll}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="size-4" />Delete all
          </Button>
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

      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px]">
          <ResumeUploadBar
            resetToken={resetToken}
            onExtracted={(d) => setP((x) => mergeExtractedProfile(x, d))}
          />
          <div className="flex flex-col justify-center rounded-xl border bg-card px-4 py-3.5 shadow-card">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Profile strength</span>
              <span className="font-mono text-sm font-semibold text-primary">{pct}%</span>
            </div>
            <Progress value={pct} className="mt-2" />
            <p className="mt-2 text-[11px] text-muted-foreground">More detail gives sharper matches.</p>
          </div>
        </div>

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
    </>
  );
}
