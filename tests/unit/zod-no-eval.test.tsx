// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { z } from "zod";
import { ZodNoEval } from "@/components/zod-no-eval";

describe("ZodNoEval", () => {
  it("switches zod's eval-based fast path off, without changing what validates", () => {
    render(<ZodNoEval />);
    expect(z.config().jitless).toBe(true);
    const schema = z.object({ email: z.string().email(), n: z.number().int().min(1) });
    expect(schema.safeParse({ email: "a@b.co", n: 2 }).success).toBe(true);
    expect(schema.safeParse({ email: "nope", n: 0 }).success).toBe(false);
  });
  it("renders nothing", () => {
    const { container } = render(<ZodNoEval />);
    expect(container).toBeEmptyDOMElement();
  });
});
