// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InvoicesView } from "@/components/invoices/invoices-page";
import type { DmsApi } from "@/lib/dms/client/api";
import { invoiceFileName, saveInvoiceToDocuments } from "@/lib/invoices/save-to-documents";
import type { Invoice } from "@/lib/invoices/types";

const inv = (over: Partial<Invoice> = {}): Invoice => ({
  id: "i1", number: "INV-7 / A", client: "Acme", clientEmail: "", description: "Work", items: [{ description: "Work", qty: 1, rateCents: 10000 }], taxRate: 0,
  sender: { name: "Me", address: "", phone: "", email: "" }, paymentMethods: [], amountCents: 10000, issuedOn: "2026-11-01", dueOn: "2026-12-01",
  status: "draft", paidOn: null, recurrence: "none", reminderDays: [], notes: "", ...over,
});

const fakeApi = (folders: { id: string; name: string; isSystem: boolean }[] = [{ id: "f-inv", name: "Invoices", isSystem: true }]) => {
  const uploadFile = vi.fn(async (...args: unknown[]) => { void args; return {} as never; });
  const api = { bootstrap: async () => ({ folders }), uploadFile } as unknown as DmsApi;
  return { api, uploadFile };
};

/** The invoices screen over a list it keeps itself, as the real page does. */
function Harness({ api, start = [], startNew, onList }: { api?: DmsApi; start?: Invoice[]; startNew?: boolean; onList?: (l: Invoice[]) => void }) {
  const [list, setList] = useState(start);
  return <InvoicesView invoices={list} onChange={(n) => { setList(n); onList?.(n); }} audit={() => {}} documentsApi={api} startNew={startNew} />;
}

describe("saveInvoiceToDocuments", () => {
  it("uploads a PDF into the Invoices folder under the Invoice category", async () => {
    const { api, uploadFile } = fakeApi([{ id: "f-other", name: "Contracts", isSystem: true }, { id: "f-inv", name: "Invoices", isSystem: true }]);
    const r = await saveInvoiceToDocuments(api, inv());
    expect(r).toEqual({ fileName: "invoice-INV-7_A.pdf", folder: "Invoices" });
    const args = uploadFile.mock.calls[0]![0] as { file: File; folderId: string | null; category: string };
    expect(args.folderId).toBe("f-inv");
    expect(args.category).toBe("invoice");
    expect(args.file.type).toBe("application/pdf");
    expect(args.file.name).toBe(invoiceFileName(inv()));
  });
  it("falls back to the top level when there is no Invoices folder, and reports a failure in plain words", async () => {
    const { api, uploadFile } = fakeApi([]);
    expect((await saveInvoiceToDocuments(api, inv())).folder).toBe("E-Files");
    expect((uploadFile.mock.calls[0]![0] as { folderId: unknown }).folderId).toBeNull();
    const bad = { bootstrap: async () => { throw new Error("offline"); } } as unknown as DmsApi;
    await expect(saveInvoiceToDocuments(bad, inv())).rejects.toBeInstanceOf(Error);
  });
});

describe("Invoices screen", () => {
  beforeEach(() => window.localStorage.clear());

  it("offers Save to E-Files on an invoice and marks it as saved", async () => {
    const { api, uploadFile } = fakeApi();
    render(<Harness api={api} start={[inv()]} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^Save INV-7 \/ A to E-Files$/ }));
    await waitFor(() => expect(uploadFile).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("In E-Files")).toBeTruthy();
  });

  it("in the preview, Save says the invoice is kept in this browser and files nothing", async () => {
    render(<InvoicesView invoices={[inv()]} onChange={() => {}} audit={() => {}} preview="Records are saved in this browser only." />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^Save INV-7 \/ A to E-Files$/ }));
    expect(await screen.findByText(/INV-7 \/ A is kept in this browser/)).toBeTruthy();
  });

  it("creating a new invoice saves a PDF copy to E-Files automatically, with nothing to tick", async () => {
    const { api, uploadFile } = fakeApi();
    let list: Invoice[] = [];
    render(<Harness api={api} startNew onList={(l) => { list = l; }} />);
    const user = userEvent.setup();
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("checkbox", { name: /save a PDF copy/i })).toBeNull();
    expect(within(dialog).getByText(/PDF copy is saved to your E-Files/)).toBeTruthy();
    await user.type(within(dialog).getByLabelText("Business name"), "Sample Co");
    await user.type(within(dialog).getByLabelText("Client", { exact: true }), "Globex");
    await user.type(within(dialog).getByLabelText("Description", { exact: true }), "Setup");
    await user.type(within(dialog).getByLabelText("Rate", { exact: true }), "100");
    await user.click(within(dialog).getByRole("button", { name: "Create invoice" }));
    await waitFor(() => expect(list).toHaveLength(1));
    await waitFor(() => expect(uploadFile).toHaveBeenCalledTimes(1));
    expect(list).toHaveLength(1); // saving the copy must not drop the new invoice
  });

  it("does not offer it without an E-Files connection", async () => {
    render(<InvoicesView invoices={[inv()]} onChange={() => {}} audit={() => {}} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^More actions for / }));
    expect(screen.queryByRole("menuitem", { name: /to E-Files/ })).toBeNull();
  });

  it("the new-invoice form says the copy is saved automatically, only when E-Files is connected", async () => {
    const { api } = fakeApi();
    const { unmount } = render(<InvoicesView invoices={[]} onChange={() => {}} audit={() => {}} documentsApi={api} startNew />);
    expect(within(await screen.findByRole("dialog")).getByText(/saved to your E-Files/)).toBeTruthy();
    unmount();
    render(<InvoicesView invoices={[]} onChange={() => {}} audit={() => {}} startNew />);
    expect(within(await screen.findByRole("dialog")).queryByText(/saved to your E-Files/)).toBeNull();
  });
});
