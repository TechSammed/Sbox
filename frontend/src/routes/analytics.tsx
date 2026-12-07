import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, CheckCircle2, Compass, FileEdit, Mail, Sparkles } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Monogram, PageHeader, Panel, fmtRel, scorePct } from "@/components/sbox/ui";
import { api } from "@/lib/api";
import { STAGES, useStore } from "@/lib/store";

export const Route = createFileRoute("/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics — Sbox" },
      { name: "description", content: "Matching scores, sector breakdown, and outreach tracking metrics." },
      { property: "og:title", content: "Analytics — Sbox" },
      { property: "og:description", content: "Real outreach and startup matching metrics." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AnalyticsPage,
});

function KpiCard({ label, value, hint, icon: Icon }: { label: string; value: string | number; hint: string; icon: typeof Mail }) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-soft">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>
        <Icon className="size-4 text-primary" />
      </div>
      <p className="mt-2 font-mono text-2xl font-semibold text-foreground">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function AnalyticsPage() {
  const matches = useStore((s) => s.matches);
  const apps = useStore((s) => s.apps);
  const outreachQuery = useQuery({ queryKey: ["outreach"], queryFn: api.outreach, retry: 1 });
  const outreach = outreachQuery.data ?? [];

  const stats = useMemo(() => {
    const drafted = outreach.filter((o) => Boolean(o.raw["draft_text"]) || Boolean(o.body)).length;
    const sent = outreach.filter((o) => o.status.toLowerCase() === "sent");
    const scores = matches.map((m) => scorePct(m.score)).filter((v): v is number => v !== null);
    const avgScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    const topScore = scores.length ? Math.round(Math.max(...scores)) : 0;
    const sendRate = drafted > 0 ? Math.round((sent.length / drafted) * 100) : 0;

    // Sector breakdown from matched startups
    const sectorMap = new Map<string, { count: number; totalPct: number }>();
    for (const m of matches) {
      const label = (m.sector || "Other").split(" - ")[0]?.trim() || "Other";
      const cur = sectorMap.get(label) ?? { count: 0, totalPct: 0 };
      const pct = scorePct(m.score) ?? 0;
      sectorMap.set(label, { count: cur.count + 1, totalPct: cur.totalPct + pct });
    }
    const sectors = Array.from(sectorMap.entries())
      .map(([sector, d]) => ({
        sector,
        startups: d.count,
        avgMatch: d.count ? Math.round(d.totalPct / d.count) : 0,
      }))
      .sort((a, b) => b.avgMatch - a.avgMatch)
      .slice(0, 8);

    const funnel = [
      { stage: "Matched", count: outreach.length || matches.length },
      { stage: "Drafted", count: drafted },
      { stage: "Sent", count: sent.length },
    ];

    const pipeline = STAGES.map((stage) => ({
      stage,
      count: apps.filter((a) => a.stage === stage).length,
    })).filter((item) => item.count > 0);

    return { drafted, sent, avgScore, topScore, sendRate, sectors, funnel, pipeline };
  }, [matches, outreach, apps]);

  const hasData = matches.length > 0 || outreach.length > 0;

  return (
    <>
      <PageHeader
        eyebrow="Analytics"
        title="Outreach & Match Analytics"
        description="Live metrics computed from your current matches, drafted emails, and SQLite outreach tracker."
      />

      {outreachQuery.isError && (
        <div className="mb-6">
          <ErrorState message={outreachQuery.error.message} onRetry={() => void outreachQuery.refetch()} />
        </div>
      )}

      {!hasData && !outreachQuery.isPending ? (
        <EmptyState
          icon={BarChart3}
          title="No analytics data yet"
          description="Run startup matching in Discover and generate outreach drafts to populate your metrics."
          action={<Button asChild><Link to="/discover">Go to Discover</Link></Button>}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Matched startups" value={matches.length} hint={matches.length ? `Top fit ${stats.topScore}% · Avg ${stats.avgScore}%` : "Run Discover to rank"} icon={Compass} />
            <KpiCard label="Outreach rows" value={outreach.length} hint="Total tracked entries in DB" icon={Sparkles} />
            <KpiCard label="Drafts written" value={stats.drafted} hint={`${stats.sendRate}% of drafted sent`} icon={FileEdit} />
            <KpiCard label="Emails sent" value={stats.sent.length} hint="Test-sent to SENDER_EMAIL" icon={CheckCircle2} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Top sectors by average match (%)">
              {stats.sectors.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">Run matching in Discover to see sector scores.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.sectors} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="sector" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="avgMatch" name="Avg Match %" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>

            <Panel title="Outreach funnel">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.funnel} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="stage" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Count" fill="var(--chart-2)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Top matched startups">
              {matches.length === 0 ? (
                <p className="text-sm text-muted-foreground">No current session matches. Run matching in Discover.</p>
              ) : (
                <div className="divide-y">
                  {matches.slice(0, 5).map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="flex min-w-0 items-center gap-3">
                        <Monogram name={m.name} className="size-8 text-[11px]" />
                        <div className="min-w-0">
                          <Link to="/startup/$startupId" params={{ startupId: m.id }} className="truncate text-sm font-medium text-foreground hover:underline">
                            {m.name}
                          </Link>
                          <p className="truncate text-xs text-muted-foreground">{m.reason || m.sector}</p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border bg-muted/40 px-2.5 py-0.5 font-mono text-xs font-semibold text-primary">
                        {Math.round(scorePct(m.score) ?? 0)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="Sent outreach log">
              {stats.sent.length === 0 ? (
                <p className="text-sm text-muted-foreground">No emails sent yet. Send a draft in Outreach to see delivery logs here.</p>
              ) : (
                <div className="divide-y">
                  {stats.sent.slice(0, 6).map((item) => {
                    const founder = typeof item.raw["founder_name"] === "string" ? item.raw["founder_name"] : "";
                    const rawScore = item.raw["match_score"];
                    const pct = typeof rawScore === "number" ? Math.round(scorePct(rawScore) ?? 0) : null;
                    return (
                      <div key={item.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {item.startupName}{founder ? ` · ${founder}` : ""}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {item.subject || "(no subject)"}{item.createdAt ? ` · ${fmtRel(item.createdAt)}` : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {pct !== null && <span className="font-mono text-xs text-muted-foreground">{pct}%</span>}
                          <span className="rounded-full bg-success/10 px-2 py-0.5 font-mono text-[10px] uppercase text-success">sent</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
