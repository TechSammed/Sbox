import { describe, expect, it } from "vitest";
import { validateAttachments } from "@/lib/attachments";

const file = (name: string, mb: number) => new File([new Uint8Array(Math.round(mb * 1024 * 1024))], name);

describe("attachment rules", () => {
  it("accepts only PDF and DOCX", () => {
    const r = validateAttachments([], [file("a.pdf", 1), file("b.docx", 1), file("c.png", 1)]);
    expect(r.accepted.map((f) => f.name)).toEqual(["a.pdf", "b.docx"]);
  });
  it("rejects files over 5 MB", () => {
    expect(validateAttachments([], [file("big.pdf", 5.5)]).accepted).toHaveLength(0);
  });
  it("caps the total at 10 MB", () => {
    const r = validateAttachments([file("x.pdf", 4)], [file("y.pdf", 4), file("z.pdf", 4)]);
    expect(r.accepted.map((f) => f.name)).toEqual(["y.pdf"]);
  });
});
