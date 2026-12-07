import { createFileRoute, Link } from "@tanstack/react-router";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/sbox/ui";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Overview — Sbox" }, { name: "description", content: "Your Sbox career workspace." }, { property: "og:title", content: "Sbox" }, { property: "og:description", content: "AI startup discovery and outreach workspace." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => (<><PageHeader eyebrow="Overview" title="Welcome to Sbox" description="Discover matched startups, write outreach and track applications." />
    <EmptyState icon={Compass} title="Start by finding matches" description="Fill in your profile, then run matching." action={<Button asChild><Link to="/discover">Go to Discover</Link></Button>} /></>),
});
