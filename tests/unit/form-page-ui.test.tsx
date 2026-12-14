// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormBuilderDialog } from "@/components/forms/form-builder-dialog";
import { FillFormDialog } from "@/components/forms/fill-form-dialog";
import type { FormTemplate } from "@/lib/forms/types";

const page = { src: "data:image/jpeg;base64,AAAA", width: 1000, height: 1300 };

vi.mock("@/lib/forms/page-image", () => ({
  pageFromImage: vi.fn(async () => ({ page: { src: "data:image/jpeg;base64,AAAA", width: 1000, height: 1300 }, blob: new Blob(["x"], { type: "image/jpeg" }) })),
}));

const draft = {
  name: "Vendor intake", description: "", documentTemplate: "",
  fields: [
    { label: "Company", type: "text", required: true, options: [], box: { x: 0.1, y: 0.2, w: 0.4, h: 0.05 } },
    { label: "Phone", type: "text", required: false, options: [] },
  ],
};

afterEach(() => { vi.unstubAllGlobals(); });

describe("form builder: exact copy from a photo", () => {
  it("shows the page with its boxes, places an unplaced field, and saves the page and boxes", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: true, data: draft }), { status: 200 })));
    const onSave = vi.fn();
    render(<FormBuilderDialog open onOpenChange={() => undefined} onSave={onSave} />);
    await userEvent.upload(screen.getByLabelText("Start from a paper form"), new File([new Uint8Array([0xff, 0xd8, 0xff])], "form.jpg", { type: "image/jpeg" }));

    expect(await screen.findByTestId("builder-page")).toBeInTheDocument();
    expect(screen.getAllByTestId("builder-box")).toHaveLength(1);
    expect(screen.getByText(/Read 2 fields\. 1 of them placed/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Place on page" }));
    expect(screen.getAllByTestId("builder-box")).toHaveLength(2);

    const left = screen.getByLabelText("Left of field 2 (percent of the page)");
    await userEvent.clear(left);
    await userEvent.type(left, "50");

    await userEvent.click(screen.getByRole("button", { name: "Create form" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0]![0];
    expect(saved.page).toEqual(page);
    expect(saved.fields[1].box.x).toBeCloseTo(0.5);
    expect(saved.fields[0].box).toEqual(draft.fields[0].box);
  });
});

const formWithPage: FormTemplate = {
  id: "f1", name: "Vendor intake", description: "", sentCount: 0, documentTemplate: "",
  page,
  fields: [
    { id: "a", label: "Company", type: "text", required: false, options: [], box: { x: 0.1, y: 0.2, w: 0.4, h: 0.05 } },
    { id: "b", label: "Notes", type: "longtext", required: false, options: [] },
  ],
};

describe("fill form: answers written onto the page", () => {
  it("puts the placed answer inside the page and lists the rest below it", async () => {
    const onSubmit = vi.fn();
    render(<FillFormDialog open form={formWithPage} onOpenChange={() => undefined} onSubmit={onSubmit} />);
    const pageView = screen.getByTestId("fill-page");
    const company = screen.getByLabelText("Company");
    expect(pageView).toContainElement(company);
    expect(company.closest("[style*='left: 10%']")).not.toBeNull();
    expect(screen.getByLabelText("Notes")).not.toBe(company);

    await userEvent.type(company, "Acme");
    await userEvent.type(screen.getByLabelText("Notes"), "Call first");
    await userEvent.type(screen.getByLabelText("Your name"), "Dana");
    await userEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit).toHaveBeenCalledWith({ a: "Acme", b: "Call first" }, "Dana");
  });
});
