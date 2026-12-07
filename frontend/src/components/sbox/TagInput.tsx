import { useState } from "react";
import { X } from "lucide-react";

export function TagInput({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [text, setText] = useState("");
  const add = () => {
    const parts = text.split(",").map((t) => t.trim()).filter((t) => t && !value.includes(t));
    if (parts.length) onChange([...value, ...parts]);
    setText("");
  };
  return (
    <div className="flex min-h-10 w-full min-w-0 flex-wrap items-center gap-1.5 overflow-hidden rounded-lg border border-input bg-card px-2 py-1.5 focus-within:ring-2 focus-within:ring-ring/40">
      {value.map((t) => (
        <span key={t} className="inline-flex max-w-full items-center gap-1 break-words rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}><X className="size-3 shrink-0" /></button>
        </span>
      ))}
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={value.length ? "" : placeholder}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1)); }}
        onBlur={add} className="min-w-12 flex-1 bg-transparent px-1 text-sm outline-hidden placeholder:text-muted-foreground" />
    </div>
  );
}
