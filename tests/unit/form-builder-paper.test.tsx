// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormBuilderDialog } from "@/components/forms/form-builder-dialog";

const draft = {
  name: "Vendor intake", description: "", documentTemplate: "Company: {{Company}}",
  fields: [{ label: "Company", type: "text", required: true, options: [] }, { label: "Insurance expiry", type: "date", required: false, options: [] }],
};

afterEach(() => { vi.unstubAllGlobals(); });

describe("form builder: start from a paper form", () => {
  it("loads the read fields into the builder for review, and saves nothing by itself", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: true, data: draft }), { status: 200 })));
    const onSave = vi.fn();
    render(<FormBuilderDialog open onOpenChange={() => undefined} onSave={onSave} />);
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "vendor.pdf", { type: "application/pdf" });
    await userEvent.upload(screen.getByLabelText("Start from a paper form"), file);
    expect(await screen.findByDisplayValue("Company")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Insurance expiry")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Vendor intake")).toBeInTheDocument();
    expect(await screen.findByText(/Nothing is saved yet/)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows the server's reason when the file cannot be read", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: false, error: { code: "validation", message: "Upload a PNG, JPG, WebP photo or a PDF." } }), { status: 400 })));
    render(<FormBuilderDialog open onOpenChange={() => undefined} onSave={() => undefined} />);
    await userEvent.upload(screen.getByLabelText("Start from a paper form"), new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "blurry.png", { type: "image/png" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Upload a PNG, JPG, WebP photo or a PDF."));
  });
});
