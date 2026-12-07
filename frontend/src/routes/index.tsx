import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Compass,
  Database,
  FileText,
  FlaskConical,
  Mail,
  Minus,
  Paperclip,
  Plus,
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
          "Add your background or upload a PDF resume, rank Indian startup founders by fit, generate personalized emails in parallel, and track outreach.",
      },
      { property: "og:title", content: "Sbox — Reach the Right Indian Startup Founders" },
      {
        property: "og:description",
        content:
          "Curated Indian startup database, smart fit ranking, personalized email drafts, and outreach tracking.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LandingPage,
});

function Reveal({
  children,
  className,
  delayMs = 0,
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}) {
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
      { threshold: 0.08 },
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

interface PersonaStartup {
  startup: string;
  founder: string;
  stage: string;
  score: number;
  keywords: string[];
  subject: string;
  snippet: string;
}

const PERSONAS: {
  id: string;
  label: string;
  skills: string[];
  matches: PersonaStartup[];
}[] = [
  {
    id: "ai",
    label: "AI / LLM Engineer",
    skills: ["Python", "PyTorch", "NLP", "RAG"],
    matches: [
      {
        startup: "Sarvam AI",
        founder: "Vivek Raghavan",
        stage: "Series A",
        score: 93,
        keywords: ["llm", "nlp", "sovereign"],
        subject: "Contributing to Sarvam AI’s Indic LLM roadmap",
        snippet:
          "I built an Indic RAG pipeline and fine-tuned multilingual models in PyTorch during my internship — eager to help Sarvam AI scale sovereign LLM evaluation.",
      },
      {
        startup: "Yellow.ai",
        founder: "Raghu Ravinutala",
        stage: "Series C",
        score: 86,
        keywords: ["genai", "conversational ai", "ml"],
        subject: "Applied NLP for Yellow.ai’s conversational agents",
        snippet:
          "Saw Yellow.ai’s enterprise GenAI push — my hands-on work reducing retrieval latency in multi-turn NLP assistants aligns directly with your ML team.",
      },
      {
        startup: "Qure.ai",
        founder: "Prashant Warier",
        stage: "Series D",
        score: 79,
        keywords: ["deep learning", "applied ml"],
        subject: "Applied ML engineering interest at Qure.ai",
        snippet:
          "Following Qure.ai’s diagnostic AI work closely — would love to share how my PyTorch model optimization experience could support your applied ML roadmap.",
      },
    ],
  },
  {
    id: "fintech",
    label: "Fintech & Risk Analyst",
    skills: ["SQL", "Credit Risk", "Python", "Payments"],
    matches: [
      {
        startup: "CRED",
        founder: "Kunal Shah",
        stage: "Late stage",
        score: 91,
        keywords: ["credit", "risk", "analytics"],
        subject: "Credit risk analytics for CRED’s data team",
        snippet:
          "My background in Python credit-scoring models and SQL underwriting pipelines maps directly to CRED’s high-trust credit and risk analytics focus.",
      },
      {
        startup: "Razorpay",
        founder: "Harshil Mathur",
        stage: "Unicorn",
        score: 87,
        keywords: ["payments", "fraud", "risk ml"],
        subject: "Risk & payments analytics at Razorpay",
        snippet:
          "Built anomaly detection dashboards on payment transaction logs — excited about helping Razorpay’s risk team sharpen real-time fraud signals.",
      },
      {
        startup: "Lendingkart",
        founder: "Harshvardhan Lunia",
        stage: "Series D",
        score: 82,
        keywords: ["sme lending", "underwriting"],
        subject: "Data-driven SME underwriting at Lendingkart",
        snippet:
          "Experienced in cashflow feature engineering for credit scoring — would value a quick chat on how Lendingkart models SME risk at scale.",
      },
    ],
  },
  {
    id: "saas",
    label: "Full-Stack & Product",
    skills: ["React", "Python", "APIs", "Analytics"],
    matches: [
      {
        startup: "Postman",
        founder: "Abhinav Asthana",
        stage: "Late stage",
        score: 90,
        keywords: ["api", "dev tools", "analytics"],
        subject: "Developer workflow tooling at Postman",
        snippet:
          "Having shipped full-stack developer tools and analytics APIs, I’d love to contribute to Postman’s product and usage insights.",
      },
      {
        startup: "Decentro",
        founder: "Rohit Taneja",
        stage: "Series A",
        score: 85,
        keywords: ["banking api", "backend", "infra"],
        subject: "Backend & API infrastructure at Decentro",
        snippet:
          "Built resilient REST webhook pipelines in Python — excited by Decentro’s banking API stack and early-stage engineering pace.",
      },
      {
        startup: "Freshworks",
        founder: "Girish Mathrubootham",
        stage: "Public",
        score: 78,
        keywords: ["saas", "crm", "data"],
        subject: "Product engineering & CRM data at Freshworks",
        snippet:
          "Passionate about clean SaaS workflows and customer telemetry — keen to explore engineering roles across Freshworks’ core CRM suite.",
      },
    ],
  },
];

const PIPELINE_STEPS = [
  {
    id: 0,
    code: "01",
    title: "Add your background",
    summary: "Upload a PDF resume or enter your contact details (name, phone, and reply email).",
    icon: UserRound,
    badge: "Resume Auto-Fill",
  },
  {
    id: 1,
    code: "02",
    title: "We find matching founders",
    summary: "Smart relevance ranking scores Indian startups and highlights shared skills.",
    icon: Compass,
    badge: "Fit Ranking",
  },
  {
    id: 2,
    code: "03",
    title: "Review your personalized email",
    summary: "Generate tailored drafts for multiple startups at once, then review each or send all.",
    icon: Mail,
    badge: "Batch Drafting",
  },
  {
    id: 3,
    code: "04",
    title: "Track your outreach",
    summary: "Attach your resume, test-send safely with replies routed to you, and track status.",
    icon: Send,
    badge: "Outreach Tracker",
  },
] as const;

const SECTORS = [
  {
    name: "AI / ML",
    count: 7,
    startups: [
      { name: "Sarvam AI", founder: "Vivek Raghavan", stage: "Series A" },
      { name: "Krutrim (Ola)", founder: "Bhavish Aggarwal", stage: "Late stage" },
      { name: "Soket AI Labs", founder: "Pratik Desai", stage: "Seed" },
      { name: "Niramai", founder: "Geetha Manjunath", stage: "Series B" },
    ],
  },
  {
    name: "Fintech",
    count: 7,
    startups: [
      { name: "CRED", founder: "Kunal Shah", stage: "Late stage" },
      { name: "Jupiter", founder: "Jitendra Gupta", stage: "Series C" },
      { name: "Decentro", founder: "Rohit Taneja", stage: "Series A" },
      { name: "Scapia", founder: "Anil Goteti", stage: "Series B" },
    ],
  },
  {
    name: "SaaS",
    count: 7,
    startups: [
      { name: "Postman", founder: "Abhinav Asthana", stage: "Late stage" },
      { name: "BrowserStack", founder: "Ritesh Arora", stage: "Late stage" },
      { name: "Chargebee", founder: "Krish Subramanian", stage: "Series H" },
      { name: "Freshworks", founder: "Girish Mathrubootham", stage: "Public" },
    ],
  },
  {
    name: "Healthtech",
    count: 7,
    startups: [
      { name: "Innovaccer", founder: "Abhinav Shashank", stage: "Unicorn" },
      { name: "Tata 1mg", founder: "Prashant Tandon", stage: "Late stage" },
      { name: "PharmEasy", founder: "Dharmil Sheth", stage: "Late stage" },
      { name: "Practo", founder: "Shashank ND", stage: "Late stage" },
    ],
  },
  {
    name: "Software & Commerce",
    count: 7,
    startups: [
      { name: "Razorpay", founder: "Harshil Mathur", stage: "Unicorn" },
      { name: "Zepto", founder: "Aadit Palicha", stage: "Late stage" },
      { name: "Shiprocket", founder: "Saahil Goel", stage: "Late stage" },
      { name: "Rapido", founder: "Aravind Sanka", stage: "Late stage" },
    ],
  },
] as const;

const FEATURES = [
  {
    title: "Curated Indian startup database",
    description:
      "35 real Indian startups across AI/ML, Fintech, SaaS, Healthtech, and Software with founder names and stage context.",
    icon: Database,
  },
  {
    title: "AI-ranked matches based on your actual background",
    description:
      "Relevance matching scores every company against your real skills and shows why each founder fits.",
    icon: Sparkles,
  },
  {
    title: "Personalized emails, not templates",
    description:
      "AI drafting weaves your real projects and background directly into each founder’s domain.",
    icon: FileText,
  },
  {
    title: "Review before you send — always",
    description:
      "Edit subjects and bodies, attach PDF/DOCX resumes, and test-send safely with Reply-To routed to your inbox.",
    icon: ShieldCheck,
  },
] as const;

const FAQS = [
  {
    q: "What does Sbox do?",
    a: "Sbox matches your background against a curated database of Indian startups, ranks founders by skill overlap, drafts personalized cold emails in parallel, and tracks your outreach status.",
  },
  {
    q: "How does PDF resume extraction work?",
    a: "Upload a PDF on the Profile page. Sbox automatically reads your name, summary, education, past companies, skills, and interests so you can review and edit before saving.",
  },
  {
    q: "Will Sbox send emails without me reviewing them?",
    a: "You stay in full control. After drafts are generated, Sbox asks whether you want to review and edit each email one-by-one or send all at once.",
  },
  {
    q: "Who receives emails in test mode?",
    a: "Every email goes strictly to your configured test inbox—never to real startup founders—with replies directed to the email address in your profile.",
  },
  {
    q: "Are my uploaded resume and attachments stored permanently?",
    a: "No. Resume extraction and attachments are handled temporarily in memory while you work and are never saved permanently.",
  },
] as const;

function HeroInteractiveWorkbench() {
  const [personaIdx, setPersonaIdx] = useState(0);
  const [selectedStartupIdx, setSelectedStartupIdx] = useState(0);

  const persona = PERSONAS[personaIdx] ?? PERSONAS[0]!;
  const focused = persona.matches[selectedStartupIdx] ?? persona.matches[0]!;

  return (
    <div className="rounded-2xl border bg-card p-5 shadow-lift sm:p-6">
      {/* Persona switcher bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Interactive Sandbox</p>
          <p className="text-sm font-semibold text-foreground">Try switching a candidate profile</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PERSONAS.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setPersonaIdx(idx);
                setSelectedStartupIdx(0);
              }}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-medium transition",
                personaIdx === idx
                  ? "border-primary bg-primary text-primary-foreground shadow-soft"
                  : "bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Active skill tags */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Profile signals:</span>
        {persona.skills.map((s) => (
          <span key={s} className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground">
            {s}
          </span>
        ))}
      </div>

      {/* Ranked startups (clickable to switch email preview) */}
      <div className="mt-4 space-y-2">
        {persona.matches.map((m, idx) => {
          const isFocused = idx === selectedStartupIdx;
          return (
            <button
              key={m.startup}
              type="button"
              onClick={() => setSelectedStartupIdx(idx)}
              className={cn(
                "flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all",
                isFocused
                  ? "border-primary/50 bg-surface-glow shadow-soft"
                  : "bg-background hover:border-border hover:bg-muted/30",
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                <Monogram name={m.startup} className="size-8 text-[11px]" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-foreground">{m.startup}</span>
                    <span className="text-[11px] text-muted-foreground">· {m.founder}</span>
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {m.stage}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-primary">
                    overlap: {m.keywords.join(", ")}
                  </p>
                </div>
              </div>
              <ScoreRing score={m.score} size={40} />
            </button>
          );
        })}
      </div>

      {/* Live tailored draft preview */}
      <div key={`${persona.id}-${focused.startup}`} className="mt-4 rounded-xl border bg-muted/30 p-4 animate-rise">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-primary">
            Personalized Draft → {focused.founder}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 font-mono text-[10px] text-success">
            <Paperclip className="size-2.5" />Resume.pdf ready
          </span>
        </div>
        <p className="mt-2 text-xs font-semibold text-foreground">Subject: {focused.subject}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{focused.snippet}</p>
      </div>
    </div>
  );
}

function InteractivePipelineBar() {
  const [activeStep, setActiveStep] = useState(0);
  const [batchMode, setBatchMode] = useState<"review" | "send-all">("review");
  const [demoSent, setDemoSent] = useState(false);

  return (
    <div className="space-y-6">
      {/* 4-Card Responsive Grid (horizontal row on desktop, vertical stack on mobile) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PIPELINE_STEPS.map((item) => {
          const selected = activeStep === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveStep(item.id)}
              className={cn(
                "flex h-full flex-col rounded-xl border p-5 text-left transition-all duration-200 hover:-translate-y-0.5",
                selected
                  ? "border-primary bg-card shadow-lift ring-1 ring-primary/20"
                  : "bg-card shadow-soft hover:shadow-lift",
              )}
            >
              <div className="flex w-full items-center justify-between">
                <div
                  className={cn(
                    "grid size-9 place-items-center rounded-lg border transition",
                    selected ? "border-primary/40 bg-accent text-primary" : "bg-muted/40 text-muted-foreground",
                  )}
                >
                  <item.icon className="size-4" />
                </div>
                <span className="font-mono text-xs font-semibold text-primary">{item.code}</span>
              </div>
              <h3 className="mt-4 text-base font-semibold text-foreground">{item.title}</h3>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">{item.summary}</p>
              <div className="mt-4 flex w-full items-center justify-between border-t pt-3">
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {item.badge}
                </span>
                <span className={cn("text-xs font-medium", selected ? "text-primary" : "text-muted-foreground")}>
                  {selected ? "Inspecting" : "Preview →"}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Interactive Stage Inspector */}
      <div className="rounded-2xl border bg-surface-glow p-5 shadow-soft sm:p-6">
        <div key={activeStep} className="animate-rise">
          {activeStep === 0 && (
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-primary">Step 01 · Input &amp; Extraction</span>
                <p className="text-sm font-semibold text-foreground">
                  Upload a PDF resume to auto-extract name, summary, education, past companies, skills, and interests — then validate contact &amp; Reply-To email.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <span className="rounded-lg border bg-card px-3 py-1.5 font-mono text-xs text-foreground">Full name *</span>
                <span className="rounded-lg border bg-card px-3 py-1.5 font-mono text-xs text-foreground">+91 Contact *</span>
                <span className="rounded-lg border bg-card px-3 py-1.5 font-mono text-xs text-foreground">Reply-To Email *</span>
              </div>
            </div>
          )}

          {activeStep === 1 && (
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-primary">Step 02 · Smart Ranking &amp; Selection</span>
                <p className="text-sm font-semibold text-foreground">
                  Instantly ranks curated Indian startups against your background and lets you select the exact founders to contact.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="rounded-md bg-accent px-2.5 py-1 font-mono text-xs text-accent-foreground">Sarvam AI · 93%</span>
                <span className="rounded-md bg-accent px-2.5 py-1 font-mono text-xs text-accent-foreground">Niramai · 88%</span>
                <span className="rounded-md border bg-card px-2.5 py-1 font-mono text-xs text-foreground">Proceed with selected (2)</span>
              </div>
            </div>
          )}

          {activeStep === 2 && (
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-primary">Step 03 · Batch Drafting Choice</span>
                <p className="text-sm font-semibold text-foreground">
                  Drafts all selected founder emails together in seconds. Review each email one-by-one or send all at once.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setBatchMode("review")}
                  className={cn(
                    "rounded-md border px-3 py-1.5 text-xs font-medium transition",
                    batchMode === "review" ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground",
                  )}
                >
                  Review each email
                </button>
                <button
                  type="button"
                  onClick={() => setBatchMode("send-all")}
                  className={cn(
                    "rounded-md border px-3 py-1.5 text-xs font-medium transition",
                    batchMode === "send-all" ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground",
                  )}
                >
                  Send all now (Test Mode)
                </button>
              </div>
            </div>
          )}

          {activeStep === 3 && (
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-primary">Step 04 · Safe Delivery &amp; Status Tracker</span>
                <p className="text-sm font-semibold text-foreground">
                  Send to your test inbox with replies directed to your email, your resume attached, and delivery status tracked automatically.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 font-mono text-[11px] uppercase",
                    demoSent ? "bg-success/10 text-success" : "bg-muted text-muted-foreground",
                  )}
                >
                  status: {demoSent ? "sent" : "draft"}
                </span>
                <button
                  type="button"
                  onClick={() => setDemoSent((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3.5 py-1.5 text-xs font-medium text-primary-foreground shadow-soft transition hover:opacity-95"
                >
                  {demoSent ? <Check className="size-3.5" /> : <Send className="size-3.5" />}
                  {demoSent ? "Reset demo" : "Simulate test send"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StartupEcosystemBento() {
  const [sectorIdx, setSectorIdx] = useState(0);
  const currentSector = SECTORS[sectorIdx] ?? SECTORS[0]!;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Interactive Sector Explorer (5 cols) */}
      <div className="flex flex-col justify-between rounded-2xl border bg-card p-6 shadow-soft lg:col-span-5">
        <div>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Curated Database</span>
            <span className="font-mono text-xs font-semibold text-foreground">35 Indian Startups</span>
          </div>
          <h3 className="mt-2 text-xl font-semibold tracking-tight text-foreground">
            Explore startups by sector
          </h3>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {SECTORS.map((sec, idx) => (
              <button
                key={sec.name}
                type="button"
                onClick={() => setSectorIdx(idx)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition",
                  sectorIdx === idx
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground",
                )}
              >
                {sec.name}
              </button>
            ))}
          </div>
        </div>

        <div key={currentSector.name} className="mt-5 divide-y rounded-xl border bg-background animate-rise">
          {currentSector.startups.map((st) => (
            <div key={st.name} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <Monogram name={st.name} className="size-7 text-[10px]" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">{st.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{st.founder}</p>
                </div>
              </div>
              <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                {st.stage}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 4 Core Differentiator Cards (7 cols) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
        {FEATURES.map((feat) => (
          <div
            key={feat.title}
            className="flex flex-col justify-between rounded-2xl border bg-card p-6 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:shadow-lift"
          >
            <div className="grid size-10 place-items-center rounded-xl border bg-accent/60 text-primary">
              <feat.icon className="size-5" />
            </div>
            <div className="mt-5">
              <h3 className="text-base font-semibold text-foreground">{feat.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feat.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FaqSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="grid gap-8 rounded-2xl border bg-card p-6 shadow-soft md:p-10 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">FAQ</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-foreground md:text-3xl">Questions</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          How matching, personalized drafting, attachments, and safe test-sending work.
        </p>
      </div>

      <div className="divide-y">
        {FAQS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div key={item.q} className="py-4 first:pt-0 last:pb-0">
              <button
                type="button"
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-4 text-left"
              >
                <span className="text-sm font-medium text-foreground md:text-base">{item.q}</span>
                <span className="grid size-7 shrink-0 place-items-center rounded-full border bg-muted/40 text-muted-foreground transition hover:bg-accent hover:text-foreground">
                  {isOpen ? <Minus className="size-3.5" /> : <Plus className="size-3.5" />}
                </span>
              </button>
              {isOpen && (
                <p className="mt-2.5 pr-6 text-sm leading-relaxed text-muted-foreground animate-rise">
                  {item.a}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LandingPage() {
  const profile = useStore((s) => s.profile);
  const ready = isProfileComplete(profile);

  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground">
      {/* Sticky Header */}
      <header className="sticky top-0 z-40 w-full border-b bg-card/95 shadow-soft backdrop-blur-md">
        <div className="mx-auto flex h-20 max-w-[1360px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
          <Logo tone="light" size="lg" />
          <nav className="hidden items-center gap-2 md:flex">
            <a href="#how-it-works" className="rounded-lg px-3.5 py-2 text-[15px] font-medium text-foreground/85 transition-colors hover:bg-accent/60 hover:text-primary">
              How it works
            </a>
            <a href="#features" className="rounded-lg px-3.5 py-2 text-[15px] font-medium text-foreground/85 transition-colors hover:bg-accent/60 hover:text-primary">
              Features
            </a>
            <a href="#faq" className="rounded-lg px-3.5 py-2 text-[15px] font-medium text-foreground/85 transition-colors hover:bg-accent/60 hover:text-primary">
              FAQ
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full border border-signal/60 bg-signal/20 px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-warning-foreground sm:inline-flex">
              <FlaskConical className="size-3.5" />Test Mode
            </span>
            <Button asChild size="default" className="h-10 bg-brand px-5 text-sm font-semibold shadow-lift transition hover:opacity-95 active:scale-[0.99]">
              <Link to="/profile">Get Started<ArrowRight className="size-4" /></Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* 1. FULL-WIDTH BALANCED HERO + LIVE INTERACTIVE SANDBOX */}
        <section className="border-b bg-surface-glow">
          <div className="mx-auto grid max-w-[1360px] items-center gap-10 px-5 py-12 sm:px-8 md:py-16 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-12 lg:px-12 lg:py-20">
            <div className="animate-rise">
              <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-primary shadow-soft">
                <Building2 className="size-3.5" />Indian Startup Outreach
              </span>
              <h1 className="mt-5 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl xl:text-[2.85rem] xl:leading-[1.1]">
                Reach the right founders, with emails that actually sound like you
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
                Add your background or upload a PDF resume, rank curated Indian startups by real skill overlap, draft personalized outreach in parallel, and track every reply from one workspace.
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

              <div className="mt-8 grid grid-cols-3 gap-4 border-t pt-6">
                <div>
                  <p className="font-mono text-xl font-semibold text-foreground">35+</p>
                  <p className="text-xs text-muted-foreground">Curated Indian startups</p>
                </div>
                <div>
                  <p className="font-mono text-xl font-semibold text-foreground">Ranked</p>
                  <p className="text-xs text-muted-foreground">Transparent fit score</p>
                </div>
                <div>
                  <p className="font-mono text-xl font-semibold text-foreground">Tailored</p>
                  <p className="text-xs text-muted-foreground">Ready-to-review drafts</p>
                </div>
              </div>
            </div>

            <div className="min-w-0 animate-rise">
              <HeroInteractiveWorkbench />
            </div>
          </div>
        </section>

        {/* 2. HOW IT WORKS */}
        <section id="how-it-works" className="mx-auto max-w-[1360px] scroll-mt-20 px-5 py-14 sm:px-8 md:py-20 lg:px-12">
          <Reveal>
            <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">How it works</p>
                <h2 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
                  Four steps from resume to tracked outreach
                </h2>
              </div>
              <p className="text-xs text-muted-foreground">Click any card to inspect that stage</p>
            </div>
            <InteractivePipelineBar />
          </Reveal>
        </section>

        {/* 3. FEATURES & CURATED DATABASE */}
        <section id="features" className="scroll-mt-20 border-y bg-muted/30">
          <div className="mx-auto max-w-[1360px] px-5 py-14 sm:px-8 md:py-20 lg:px-12">
            <Reveal>
              <div className="mb-8 max-w-2xl">
                <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">Why it’s different</p>
                <h2 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
                  Built for signal, control, and real personalization
                </h2>
              </div>
              <StartupEcosystemBento />
            </Reveal>
          </div>
        </section>

        {/* 4. FAQ */}
        <section id="faq" className="mx-auto max-w-[1360px] scroll-mt-20 px-5 py-14 sm:px-8 md:py-16 lg:px-12">
          <Reveal>
            <FaqSection />
          </Reveal>
        </section>

        {/* 5. FINAL CTA */}
        <section className="mx-auto max-w-[1360px] px-5 pb-14 sm:px-8 md:pb-20 lg:px-12">
          <Reveal>
            <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-sidebar-border bg-sidebar px-6 py-10 text-sidebar-accent-foreground shadow-lift md:flex-row md:items-center md:px-12 md:py-14">
              <div className="max-w-xl">
                <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
                  Ready to reach the right startup founders?
                </h2>
                <p className="mt-2 text-sm text-sidebar-foreground/80">
                  Start with your profile or upload a PDF resume to rank startups and generate your first batch of personalized emails.
                </p>
              </div>
              <Button asChild size="lg" className="shrink-0 bg-brand shadow-lift transition hover:opacity-95 active:scale-[0.99]">
                <Link to="/profile">Get Started<ArrowRight className="size-4" /></Link>
              </Button>
            </div>
          </Reveal>
        </section>
      </main>

      {/* 6. FOOTER */}
      <footer className="border-t bg-card">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-5 py-6 text-xs text-muted-foreground sm:px-8 lg:px-12">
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
