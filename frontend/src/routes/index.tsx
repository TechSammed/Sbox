import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Database,
  FileText,
  FlaskConical,
  Mail,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/sbox/AppShell";
import { Monogram, ScoreRing } from "@/components/sbox/ui";
import { isProfileComplete, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sbox — Reach the Right Indian Startup Founders" },
      {
        name: "description",
        content:
          "Add your background, match with Indian startup founders by fit, draft personalized emails, and track outreach in one workspace.",
      },
      { property: "og:title", content: "Sbox — Reach the Right Indian Startup Founders" },
      {
        property: "og:description",
        content:
          "Curated Indian startup database, TF-IDF matching, personalized email drafts, and outreach tracking.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LandingPage,
});

function Reveal({ children, className, delayMs = 0 }: { children: ReactNode; className?: string; delayMs?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={cn(
        "transition-all duration-500 ease-out will-change-transform",
        visible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Add your background",
    description: "Enter your skills and details or upload a PDF resume for instant extraction.",
    icon: UserRound,
  },
  {
    step: "02",
    title: "We find matching founders",
    description: "Rank Indian startups by fit and select the founders you want to reach.",
    icon: Compass,
  },
  {
    step: "03",
    title: "Review your personalized email",
    description: "Edit AI-drafted cold emails built from real shared context, and attach files.",
    icon: Mail,
  },
  {
    step: "04",
    title: "Track your outreach",
    description: "Test-send safely and monitor drafted and sent outreach from one tracker.",
    icon: Send,
  },
] as const;

const FEATURES = [
  {
    title: "Curated Indian startup database",
    description:
      "Start from real Indian startups across AI/ML, Fintech, SaaS, and Healthtech with founder names, stages, and relevance notes.",
    icon: Database,
  },
  {
    title: "AI-ranked matches based on your actual background",
    description:
      "TF-IDF cosine similarity scores every startup against your real skills and experience, showing exact overlapping keywords.",
    icon: Sparkles,
  },
  {
    title: "Personalized emails, not templates",
    description:
      "Generate non-generic founder emails concurrently with Groq using your background, startup context, and match signals.",
    icon: FileText,
  },
  {
    title: "Review before you send — always",
    description:
      "Edit every subject and body, attach your PDF or DOCX resume, and test-send safely with Reply-To routed to your email.",
    icon: ShieldCheck,
  },
] as const;

function HeroPreviewCard() {
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-lift md:p-6">
      <div className="flex items-center justify-between border-b pb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Matched Founders</p>
          <p className="mt-0.5 text-sm font-semibold text-foreground">Top fits for your profile</p>
        </div>
        <span className="rounded-full bg-accent px-2.5 py-0.5 font-mono text-[10px] font-medium text-accent-foreground">
          35 ranked
        </span>
      </div>

      <div className="mt-4 space-y-3">
        <div className="flex items-center justify-between gap-3 rounded-xl border bg-surface-glow p-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <Monogram name="Sarvam AI" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">Sarvam AI · Vivek Raghavan</p>
              <p className="truncate text-xs text-muted-foreground">Matched on shared keywords: llm, nlp</p>
            </div>
          </div>
          <ScoreRing score={92} size={42} />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border bg-background p-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <Monogram name="Yellow.ai" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">Yellow.ai · Raghu Ravinutala</p>
              <p className="truncate text-xs text-muted-foreground">Matched on shared keywords: genai, ml</p>
            </div>
          </div>
          <ScoreRing score={86} size={42} />
        </div>
      </div>

      <div className="mt-4 rounded-xl border bg-muted/40 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-primary">Generated Draft</span>
          <span className="rounded-full bg-success/10 px-2 py-0.5 font-mono text-[10px] text-success">Ready to review</span>
        </div>
        <p className="mt-2 text-xs font-semibold text-foreground">Subject: Contributing to Sarvam AI’s Indic LLM roadmap</p>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          Hi Vivek — I spent my internship fine-tuning LLMs with PyTorch and building multilingual NLP pipelines...
        </p>
      </div>
    </div>
  );
}

function LandingPage() {
  const profile = useStore((s) => s.profile);
  const ready = isProfileComplete(profile);

  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:px-8">
          <Logo tone="light" />
          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#how-it-works" className="transition-colors hover:text-foreground">How it works</a>
            <a href="#features" className="transition-colors hover:text-foreground">Why it’s different</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 rounded-full border border-signal/50 bg-signal/15 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-warning-foreground sm:inline-flex">
              <FlaskConical className="size-3" />Test Mode
            </span>
            <Button asChild size="sm" className="bg-brand shadow-lift transition hover:opacity-95 active:scale-[0.99]">
              <Link to="/profile">Get Started<ArrowRight className="size-3.5" /></Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* 1. HERO */}
        <section className="bg-surface-glow border-b">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 md:px-8 md:py-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
            <div className="animate-rise">
              <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
                Cold Outreach for Indian Startups
              </p>
              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl md:text-[2.65rem] md:leading-[1.12]">
                Reach the right founders, with emails that actually sound like you
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
                Add your background once, find matching Indian startup founders ranked by real skill overlap, review personalized email drafts, and track every outreach.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Button asChild size="lg" className="bg-brand shadow-lift transition hover:opacity-95 active:scale-[0.99]">
                  <Link to="/profile">Get Started<ArrowRight className="size-4" /></Link>
                </Button>
                {ready ? (
                  <Button asChild size="lg" variant="outline">
                    <Link to="/discover">
                      <CheckCircle2 className="size-4 text-success" />Continue to Discover
                    </Link>
                  </Button>
                ) : (
                  <Button asChild size="lg" variant="outline">
                    <a href="#how-it-works">See how it works</a>
                  </Button>
                )}
              </div>
            </div>

            <div className="animate-rise">
              <HeroPreviewCard />
            </div>
          </div>
        </section>

        {/* 2. HOW IT WORKS */}
        <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-14 md:px-8 md:py-20">
          <Reveal>
            <div className="mb-8 max-w-2xl">
              <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">How it works</p>
              <h2 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
                Four steps from your background to tracked outreach
              </h2>
            </div>
          </Reveal>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item, idx) => (
              <Reveal key={item.step} delayMs={idx * 70}>
                <div className="flex h-full flex-col rounded-xl border bg-card p-5 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:shadow-lift">
                  <div className="flex items-center justify-between">
                    <div className="grid size-9 place-items-center rounded-lg border bg-accent/50 text-primary">
                      <item.icon className="size-4" />
                    </div>
                    <span className="font-mono text-xs font-medium text-muted-foreground">{item.step}</span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-foreground">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* 3. FEATURES */}
        <section id="features" className="border-y bg-muted/30">
          <div className="mx-auto max-w-6xl px-4 py-14 md:px-8 md:py-20">
            <Reveal>
              <div className="mb-8 max-w-2xl">
                <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">Why it’s different</p>
                <h2 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
                  Built for real signal, not spray-and-pray outreach
                </h2>
              </div>
            </Reveal>

            <div className="grid gap-5 sm:grid-cols-2">
              {FEATURES.map((feat, idx) => (
                <Reveal key={feat.title} delayMs={idx * 70}>
                  <div className="flex h-full items-start gap-4 rounded-xl border bg-card p-6 shadow-soft transition duration-200 hover:shadow-lift">
                    <div className="grid size-10 shrink-0 place-items-center rounded-lg border bg-accent/60 text-primary">
                      <feat.icon className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-foreground">{feat.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{feat.description}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 4. FINAL CTA */}
        <section className="mx-auto max-w-6xl px-4 py-14 md:px-8 md:py-20">
          <Reveal>
            <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border bg-surface-glow p-7 shadow-soft md:flex-row md:items-center md:p-10">
              <div className="max-w-xl">
                <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                  Ready to match with Indian startup founders?
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Add your profile or upload a PDF resume to rank startups and generate your first batch of personalized drafts.
                </p>
              </div>
              <Button asChild size="lg" className="shrink-0 bg-brand shadow-lift transition hover:opacity-95 active:scale-[0.99]">
                <Link to="/profile">Get Started<ArrowRight className="size-4" /></Link>
              </Button>
            </div>
          </Reveal>
        </section>
      </main>

      {/* 5. FOOTER */}
      <footer className="border-t bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground md:px-8">
          <span className="font-medium text-foreground">Sbox · Cold-Emailing Tool for Indian Startups</span>
          <a
            href="https://github.com/TechSammed/Sbox"
            target="_blank"
            rel="noreferrer"
            className="transition-colors hover:text-foreground hover:underline"
          >
            GitHub
          </a>
        </div>
      </footer>
    </div>
  );
}
