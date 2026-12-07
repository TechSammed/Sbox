import { createFileRoute } from "@tanstack/react-router";
import { Construction } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/sbox/ui";

export const Route = createFileRoute("/analytics")({
  head: () => ({ meta: [{ title: "Analytics — Sbox" }, { name: "description", content: "Sbox analytics" }, { property: "og:title", content: "Analytics — Sbox" }, { property: "og:description", content: "Sbox analytics" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => (<><PageHeader eyebrow="Analytics" title="Analytics" /><EmptyState icon={Construction} title="Coming next" description="This section isn't built yet." /></>),
});
