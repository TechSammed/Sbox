import { createFileRoute } from "@tanstack/react-router";
import { Construction } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/sbox/ui";

export const Route = createFileRoute("/documents")({
  head: () => ({ meta: [{ title: "Documents — Sbox" }, { name: "description", content: "Sbox documents" }, { property: "og:title", content: "Documents — Sbox" }, { property: "og:description", content: "Sbox documents" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => (<><PageHeader eyebrow="Documents" title="Documents" /><EmptyState icon={Construction} title="Coming next" description="This section isn't built yet." /></>),
});
