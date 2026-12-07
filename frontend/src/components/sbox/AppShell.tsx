import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3, CalendarDays, Compass, FileText, KanbanSquare, LayoutDashboard, Lock, Mail, Search, UserRound, Star, Command as CmdIcon,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { api, API_BASE_URL } from "@/lib/api";
import { hydrateStore, isProfileComplete, useStore } from "@/lib/store";
import { TestModeChip } from "./ui";
import { cn } from "@/lib/utils";

export const NAV = [
  { title: "Overview", url: "/", icon: LayoutDashboard, key: "o" },
  { title: "My Profile", url: "/profile", icon: UserRound, key: "p" },
  { title: "Discover", url: "/discover", icon: Compass, key: "d" },
  { title: "Outreach", url: "/outreach", icon: Mail, key: "e" },
  { title: "Applications", url: "/applications", icon: KanbanSquare, key: "a" },
  { title: "Calendar", url: "/calendar", icon: CalendarDays, key: "c" },
  { title: "Documents", url: "/documents", icon: FileText, key: "f" },
  { title: "Analytics", url: "/analytics", icon: BarChart3, key: "n" },
] as const;

export function Logo({
  compact,
  tone = "sidebar",
  size = "default",
}: {
  compact?: boolean;
  tone?: "sidebar" | "light";
  size?: "default" | "lg";
}) {
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 32 32" className={cn("shrink-0", size === "lg" ? "size-9" : "size-7")} aria-hidden>
        <rect width="32" height="32" rx="8" className="fill-sidebar-primary" />
        <path d="M9 12.5h9.5a3 3 0 0 1 0 6H13.5a3 3 0 0 0 0 6H23" className="fill-none stroke-sidebar-primary-foreground" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="23" cy="9.5" r="2" className="fill-sidebar-primary-foreground" />
      </svg>
      {!compact && (
        <span
          className={cn(
            "font-semibold tracking-tight",
            size === "lg" ? "text-[22px] font-bold" : "text-[17px]",
            tone === "light" ? "text-foreground" : "text-sidebar-accent-foreground",
          )}
        >
          sbox
        </span>
      )}
    </div>
  );
}

function Health() {
  const q = useQuery({ queryKey: ["health"], queryFn: api.health, retry: false, refetchInterval: 60_000, enabled: !!API_BASE_URL });
  const state = !API_BASE_URL ? "unset" : q.isPending ? "checking" : q.isError ? "down" : "up";
  const label = { unset: "API not configured", checking: "Connecting…", down: "API unreachable", up: "API connected" }[state];
  return (
    <div className="flex items-center gap-2 rounded-lg bg-sidebar-accent px-3 py-2 text-xs text-sidebar-foreground group-data-[collapsible=icon]:hidden">
      <span className={cn("size-2 rounded-full", state === "up" ? "bg-success" : state === "checking" ? "bg-signal animate-pulse" : "bg-destructive")} />
      {label}
    </div>
  );
}

function AppSidebar({ unlocked }: { unlocked: boolean }) {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const { state } = useSidebar();
  const recent = useStore((s) => s.recent);
  const active = (u: string) => (u === "/" ? path === "/" : path.startsWith(u));
  const isOpenRoute = (u: string) => u === "/" || u === "/profile";
  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      <SidebarHeader className="px-3 py-4"><Logo compact={state === "collapsed"} /></SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="font-mono text-[10px] uppercase tracking-[0.16em] text-sidebar-foreground/50">Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((n) => {
                const locked = !unlocked && !isOpenRoute(n.url);
                return (
                  <SidebarMenuItem key={n.url}>
                    {locked ? (
                      <SidebarMenuButton
                        tooltip={`${n.title} — complete Profile first`}
                        aria-disabled="true"
                        className="cursor-not-allowed opacity-45 hover:bg-transparent"
                      >
                        <Lock className="size-4" /><span>{n.title}</span>
                      </SidebarMenuButton>
                    ) : (
                      <SidebarMenuButton asChild isActive={active(n.url)} tooltip={n.title}
                        className="data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-primary">
                        <Link to={n.url}><n.icon className="size-4" /><span>{n.title}</span></Link>
                      </SidebarMenuButton>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {recent.length > 0 && (
          <SidebarGroup className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel className="font-mono text-[10px] uppercase tracking-[0.16em] text-sidebar-foreground/50">Recently viewed</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {recent.slice(0, 5).map((r) => (
                  <SidebarMenuItem key={r.id}>
                    <SidebarMenuButton asChild size="sm">
                      <Link to="/startup/$startupId" params={{ startupId: r.id }}><Star className="size-3.5 opacity-60" /><span className="truncate">{r.name}</span></Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="p-3"><Health /></SidebarFooter>
    </Sidebar>
  );
}

function Palette({ open, setOpen, unlocked }: { open: boolean; setOpen: (o: boolean) => void; unlocked: boolean }) {
  const nav = useNavigate();
  const matches = useStore((s) => s.matches);
  const go = (fn: () => void) => { setOpen(false); fn(); };
  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Jump to a page or startup…" />
      <CommandList>
        <CommandEmpty>Nothing found.</CommandEmpty>
        <CommandGroup heading="Pages">
          {NAV.filter((n) => unlocked || n.url === "/" || n.url === "/profile").map((n) => (
            <CommandItem key={n.url} onSelect={() => go(() => void nav({ to: n.url }))}>
              <n.icon className="size-4" />{n.title}
              <span className="ml-auto font-mono text-[10px] text-muted-foreground">G {n.key.toUpperCase()}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        {unlocked && matches.length > 0 && (
          <CommandGroup heading="Matched startups">
            {matches.slice(0, 30).map((m) => (
              <CommandItem key={m.id} value={`${m.name} ${m.sector}`} onSelect={() => go(() => void nav({ to: "/startup/$startupId", params: { startupId: m.id } }))}>
                <Compass className="size-4" />{m.name}<span className="ml-auto text-xs text-muted-foreground">{m.sector}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const path = useRouterState({ select: (r) => r.location.pathname });
  const profile = useStore((s) => s.profile);
  const unlocked = isProfileComplete(profile);
  const isLanding = path === "/";
  const isOpenRoute = isLanding || path.startsWith("/profile");
  useEffect(() => { hydrateStore(); }, []);
  useEffect(() => {
    if (isLanding) return;
    let g = false;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); return; }
      const t = e.target as HTMLElement;
      if (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      if (e.key === "g") { g = true; setTimeout(() => (g = false), 800); return; }
      if (g) {
        const n = NAV.find((x) => x.key === e.key);
        if (n && (unlocked || n.url === "/" || n.url === "/profile")) { g = false; void nav({ to: n.url }); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nav, unlocked, isLanding]);
  if (isLanding) {
    return <div className="min-h-screen bg-background">{children}</div>;
  }
  const current = NAV.find((n) => (n.url === "/" ? path === "/" : path.startsWith(n.url)));
  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar unlocked={unlocked} />
        <SidebarInset className="min-w-0 bg-background">
          <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur-md md:px-6">
            <SidebarTrigger />
            <span className="hidden text-sm font-medium text-muted-foreground sm:inline">{current?.title ?? "Startup"}</span>
            <button onClick={() => setOpen(true)}
              className="ml-auto flex h-9 w-full max-w-xs items-center gap-2 rounded-lg border bg-card px-3 text-sm text-muted-foreground shadow-soft transition hover:border-primary/40">
              <Search className="size-4" /><span className="truncate">Search Sbox</span>
              <kbd className="ml-auto hidden items-center gap-0.5 rounded border bg-muted px-1.5 font-mono text-[10px] sm:inline-flex"><CmdIcon className="size-2.5" />K</kbd>
            </button>
            <TestModeChip />
          </header>
          <main key={path} className="mx-auto w-full max-w-[1400px] px-4 py-8 animate-rise md:px-8">
            {!unlocked && !isOpenRoute ? (
              <div className="mx-auto max-w-lg rounded-2xl border bg-card p-8 text-center shadow-soft">
                <div className="mx-auto mb-4 grid size-12 place-items-center rounded-xl border bg-muted/40">
                  <Lock className="size-5 text-primary" />
                </div>
                <h2 className="text-xl font-semibold text-foreground">Complete your profile first</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Before matching startups or drafting outreach, fill in your required details: <strong>Full name</strong>, <strong>Contact (phone)</strong>, and a valid <strong>Email</strong>.
                </p>
                <Button asChild className="mt-6 bg-brand shadow-lift">
                  <Link to="/profile">Go to My Profile</Link>
                </Button>
              </div>
            ) : children}
          </main>
        </SidebarInset>
      </div>
      <Palette open={open} setOpen={setOpen} unlocked={unlocked} />
    </SidebarProvider>
  );
}
