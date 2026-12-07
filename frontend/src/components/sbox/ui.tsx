import type { ReactNode } from "react";
import { AlertTriangle, BadgeCheck, CircleDashed, FlaskConical, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">{eyebrow}</p>}
        <h1 className="text-3xl font-semibold tracking-tight text-foreground md:text-[2.1rem]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border bg-card shadow-soft", className)}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b px-5 py-3.5">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-surface-glow px-6 py-14 text-center animate-rise">
      <div className="mb-4 grid size-12 place-items-center rounded-xl border bg-card shadow-soft">
        <Icon className="size-5 text-primary" />
      </div>
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-foreground">Something didn't load</p>
        <p className="mt-0.5 text-muted-foreground">{message}</p>
      </div>
      {onRetry && <button onClick={onRetry} className="shrink-0 rounded-md border bg-card px-3 py-1 text-xs font-medium hover:bg-muted">Retry</button>}
    </div>
  );
}

export function ScoreRing({ score, size = 44 }: { score: number | null; size?: number }) {
  if (score === null || Number.isNaN(score)) return <span className="font-mono text-xs text-muted-foreground">—</span>;
  const pct = score <= 1 ? score * 100 : score;
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} className="fill-none stroke-muted" strokeWidth={4} />
        <circle cx={size / 2} cy={size / 2} r={r} className="fill-none stroke-primary transition-[stroke-dashoffset] duration-700" strokeWidth={4} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, pct) / 100)} />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-mono text-[11px] font-semibold text-foreground">{Math.round(pct)}</span>
    </div>
  );
}

export const scorePct = (s: number | null) => (s === null ? null : s <= 1 ? s * 100 : s);

export function Verification({ value }: { value: string }) {
  const v = value.toLowerCase();
  const ok = ["verified", "valid", "true", "deliverable"].includes(v);
  if (!value) return <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><CircleDashed className="size-3.5" />Unknown</span>;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
      ok ? "bg-success/10 text-success" : "bg-warning/15 text-warning-foreground")}>
      {ok ? <BadgeCheck className="size-3.5" /> : <CircleDashed className="size-3.5" />}{value}
    </span>
  );
}

export function Monogram({ name, className }: { name: string; className?: string }) {
  const letters = name.split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase();
  return <div className={cn("grid size-9 shrink-0 place-items-center rounded-lg bg-brand font-mono text-xs font-semibold text-primary-foreground", className)}>{letters || "S"}</div>;
}

export function TestModeChip() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-signal/50 bg-signal/15 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-warning-foreground">
          <FlaskConical className="size-3" />Test mode
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">Every email is delivered only to the configured SENDER_EMAIL, never to founders.</TooltipContent>
    </Tooltip>
  );
}

export const fmtDate = (iso: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "");
export const fmtRel = (iso: string) => {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  return `${Math.floor(d / 86400)}d ago`;
};
