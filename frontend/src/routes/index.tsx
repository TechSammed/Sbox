import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Check, CheckCircle2, Compass, FileText, FlaskConical, Mail, Paperclip, Send, Sparkles, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/sbox/AppShell";
import { isProfileComplete, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sbox — AI Cold Outreach for Indian Startups" },
      { name: "description", content: "Upload your resume, match with Indian startup founders, generate tailored outreach in parallel, and send safely." },
      { property: "og:title", content: "Sbox — AI Cold Outreach for Indian Startups" },
      { property: "og:description", content: "Targeted startup discovery, AI-drafted founder emails, and outreach tracking." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LandingPage,
});

const WORKFLOW = [
  {
    id: 0,
    code: "01",
    label: "Profile & Resume",
    title: "Extract your background in seconds",
    description: "Upload a PDF resume (or fill in manually) — Sbox extracts your summary, education, past companies, skills, and interests for review.",
    icon: UserRound,
  },
  {
    id: 1,
    code: "02",
    label: "Founder Matching",
    title: "Rank Indian startups by real fit",
    description: "TF-IDF cosine similarity matches your background against curated Indian startups and surfaces exact keyword match reasons.",
    icon: Compass,
  },
  {
    id: 2,
    code: "03",
    label: "Parallel Drafts",
    title: "Write personalized founder emails at once",
    description: "Select multiple startups and generate non-generic Groq cold emails concurrently — then review one-by-one or send all.",
    icon: Mail,
  },
  {
    id: 3,
    code: "04",
    label: "Attach & Track",
    title: "Safe test delivery with Reply-To routing",
    description: "Attach your PDF/DOCX resume, test-send safely to SENDER_EMAIL with replies routed to your email, and track every status.",
    icon: Send,
  },
] as const;

const SAMPLE_MATCHES = [
  { name: "Sarvam AI", founder: "Vivek Raghavan", stage: "Series A", score: 92, reason: "Matched on shared keywords: llm, nlp, pytorch", selected: true },
  { name: "Soket AI Labs", founder: "Pratik Desai", stage: "Seed", score: 86, reason: "Matched on shared keywords: multilingual, llm", selected: true },
  { name: "Yellow.ai", founder: "Raghu Ravinutala", stage: "Series C", score: 79, reason: "Matched on shared keywords: genai, conversational ai", selected: false },
];

function InteractivePreview({ active, onSelect }: { active: number; onSelect: (i: number) => void }) {
  const [selectedDemo, setSelectedDemo] = useState<string[]>(["Sarvam AI", "Soket AI Labs"]);
  const toggleDemo = (name: string) =>
    setSelectedDemo((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]));

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-lift">
      <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-3">
        <div className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
          <span className="ml-2 font-mono text-[11px] text-muted-foreground">sbox.workspace / {WORKFLOW[active]?.label.toLowerCase()}</span>
        </div>
        <div className="flex items-center gap-1">
          {WORKFLOW.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => onSelect(w.id)}
              className={cn(
                "rounded-md px-2 py-0.5 font-mono text-[10px] transition",
                active === w.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {w.code}
            </button>
          ))}
        </div>
      </div>

      <div key={active} className="min-h-[340px] p-6 animate-rise">
        {active === 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-dashed bg-surface-glow px-4 py-3">
              <div className="flex items-center gap-2.5">
                <FileText className="size-4 text-primary" />
                <div>
                  <p className="text-xs font-medium text-foreground">Rohan_Verma_Resume.pdf</p>
                  <p className="text-[11px] text-muted-foreground">Extracted via pypdf + Groq JSON</p>
                </div>
              </div>
              <span className="rounded-full bg-success/10 px-2 py-0.5 font-mono text-[10px] font-medium text-success">Ready to review</span>
            </div>
            <div className="grid gap-3 rounded-xl border bg-background p-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="font-mono text-[10px] uppercase text-muted-foreground">Name</span>
                  <p className="mt-0.5 font-medium text-foreground">Rohan Verma</p>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase text-muted-foreground">Reply-To Email</span>
                  <p className="mt-0.5 font-medium text-foreground">rohan@example.com</p>
                </div>
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase text-muted-foreground">Skills</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {["Python", "PyTorch", "NLP", "LLM Fine-tuning", "FastAPI"].map((s) => (
                    <span key={s} className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground">{s}</span>
                  ))}
                </div>
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase text-muted-foreground">Education &amp; Experience</span>
                <p className="mt-1 text-muted-foreground">B.Tech CS, IIT Bombay · ML Intern at Sarvam AI</p>
              </div>
            </div>
          </div>
        )}

        {active === 1 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Click rows to select startups for outreach</p>
              <span className="font-mono text-[11px] text-primary">{selectedDemo.length} selected</span>
            </div>
            {SAMPLE_MATCHES.map((m) => {
              const checked = selectedDemo.includes(m.name);
              return (
                <button
                  key={m.name}
                  type="button"
                  onClick={() => toggleDemo(m.name)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition",
                    checked ? "border-primary/60 bg-accent/35" : "bg-background hover:bg-muted/40",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={cn("grid size-4 place-items-center rounded border", checked ? "border-primary bg-primary text-primary-foreground" : "border-input")}>
                        {checked && <Check className="size-3" />}
                      </span>
                      <span className="text-sm font-semibold text-foreground">{m.name}</span>
                      <span className="text-xs text-muted-foreground">· {m.founder} ({m.stage})</span>
                    </div>
                    <p className="mt-1 pl-6 text-xs text-muted-foreground">{m.reason}</p>
                  </div>
                  <span className="shrink-0 rounded-full border bg-card px-2.5 py-1 font-mono text-xs font-semibold text-primary">{m.score}%</span>
                </button>
              );
            })}
          </div>
        )}

        {active === 2 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg bg-accent/40 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-foreground">
                <Sparkles className="size-3.5 text-primary" />Generated 2 drafts concurrently
              </span>
              <span className="font-mono text-[10px] text-muted-foreground">Draft 1 of 2</span>
            </div>
            <div className="rounded-xl border bg-background p-4 text-xs leading-relaxed">
              <p className="font-semibold text-foreground">Subject: Contributing to Sarvam AI’s Indic LLM roadmap</p>
              <p className="mt-3 text-muted-foreground">Hi Vivek,</p>
              <p className="mt-2 text-muted-foreground">
                I’m a CS grad who built multilingual RAG and PyTorch fine-tuning pipelines during my internship. Seeing Sarvam AI’s Series A push on sovereign Indian LLMs, I’d love to share how my hands-on NLP work maps directly to your ML team’s goals.
              </p>
              <p className="mt-2 text-muted-foreground">Best,<br />Rohan Verma</p>
            </div>
          </div>
        )}

        {active === 3 && (
          <div className="space-y-3">
            <div className="rounded-xl border bg-background p-4 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">To (Test Mode): <strong className="font-mono text-foreground">SENDER_EMAIL</strong></span>
                <span className="rounded-full bg-success/10 px-2 py-0.5 font-mono text-[10px] font-medium text-success">Sent</span>
              </div>
              <p className="text-muted-foreground">Reply-To: <span className="font-mono text-foreground">rohan@example.com</span></p>
              <div className="flex items-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-1 text-[11px]">
                  <Paperclip className="size-3 text-primary" />Rohan_Verma_Resume.pdf
                </span>
              </div>
            </div>
            <div className="rounded-xl border bg-card">
              <div className="border-b px-3.5 py-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Outreach Tracker</div>
              {[
                { company: "Sarvam AI", founder: "Vivek Raghavan", status: "sent" },
                { company: "Soket AI Labs", founder: "Pratik Desai", status: "sent" },
              ].map((row) => (
                <div key={row.company} className="flex items-center justify-between border-b last:border-0 px-3.5 py-2.5 text-xs">
                  <div>
                    <span className="font-medium text-foreground">{row.company}</span>
                    <span className="ml-2 text-muted-foreground">{row.founder}</span>
                  </div>
                  <span className="rounded-full bg-success/10 px-2 py-0.5 font-mono text-[10px] uppercase text-success">{row.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t bg-muted/20 px-5 py-3 text-xs">
        <span className="text-muted-foreground">Interactive preview · click steps 01–04 above</span>
        <Link to="/profile" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
          Start with your profile<ArrowRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}

function LandingPage() {
  const profile = useStore((s) => s.profile);
  const ready = isProfileComplete(profile);
  const [active, setActive] = useState(0);

  return (
    <div className="min-h-screen bg-surface-glow">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:px-8">
        <Logo />
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 rounded-full border border-signal/50 bg-signal/15 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-warning-foreground sm:inline-flex">
            <FlaskConical className="size-3" />Test Mode
          </span>
          <Button asChild size="sm" className="bg-brand shadow-lift">
            <Link to="/profile">Get Started<ArrowRight className="size-3.5" /></Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-8 md:px-8 lg:min-h-[calc(100vh-4.5rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:py-10">
        <div className="animate-rise">
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-primary shadow-soft">
            <Sparkles className="size-3.5" />Cold Outreach · Indian Startups
          </span>

          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-foreground md:text-[2.6rem] md:leading-[1.12]">
            Find the right startup founders and send outreach that gets read.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Add your background or upload a resume, rank relevant Indian startups with transparent match reasons, generate tailored emails in parallel, and track every outreach safely.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="bg-brand shadow-lift">
              <Link to="/profile">Get Started<ArrowRight className="size-4" /></Link>
            </Button>
            {ready && (
              <Button asChild size="lg" variant="outline">
                <Link to="/discover">
                  <CheckCircle2 className="size-4 text-success" />Continue to Discover
                </Link>
              </Button>
            )}
          </div>

          <div className="mt-8 grid gap-2 sm:grid-cols-2">
            {WORKFLOW.map((step) => {
              const selected = active === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActive(step.id)}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-3.5 text-left transition",
                    selected ? "border-primary/60 bg-card shadow-soft" : "border-transparent bg-card/50 hover:border-border hover:bg-card",
                  )}
                >
                  <div className={cn("grid size-8 shrink-0 place-items-center rounded-lg border", selected ? "border-primary/40 bg-accent text-primary" : "bg-muted/40 text-muted-foreground")}>
                    <step.icon className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-primary">{step.code}</span>
                      <span className="text-xs font-semibold text-foreground">{step.label}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">{step.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <InteractivePreview active={active} onSelect={setActive} />
      </main>
    </div>
  );
}
