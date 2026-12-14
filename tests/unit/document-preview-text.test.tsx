// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { DocumentPreview } from "@/components/dms/document-preview";
import type { DmsApi } from "@/lib/dms/client/api";
import type { DocumentRecord } from "@/lib/dms/types";

const doc = (over: Partial<DocumentRecord> = {}): DocumentRecord => ({
  id: "d1", workspaceId: "w1", folderId: null, originalName: "quote.docx", displayName: "Quote",
  storageKey: "k", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", sizeBytes: 1,
  category: "other", tags: [], uploadedBy: "u", uploadedByName: "Ann", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
  expiresAt: null, starred: false, status: "ready", deletedAt: null, currentVersion: 1, contentStatus: "indexed", contentReason: null,
  ...over,
} as DocumentRecord);

describe("preview of a Word or Excel file", () => {
  it("shows the text read from it, beside the download button", async () => {
    const api = { getDocumentText: vi.fn(async () => "Quote for the north roof, 40 squares") } as unknown as DmsApi;
    render(<DocumentPreview api={api} doc={doc()} onDownload={() => undefined} />);
    expect(await screen.findByTestId("document-text")).toHaveTextContent("Quote for the north roof, 40 squares");
    expect(api.getDocumentText).toHaveBeenCalledWith("d1");
    expect(screen.getByRole("button", { name: /Download to View/ })).toBeInTheDocument();
  });

  it("does not ask for text that was never read", async () => {
    const api = { getDocumentText: vi.fn(async () => null) } as unknown as DmsApi;
    render(<DocumentPreview api={api} doc={doc({ contentStatus: "unsupported" })} onDownload={() => undefined} />);
    expect(await screen.findByTestId("preview-unsupported")).toBeInTheDocument();
    expect(api.getDocumentText).not.toHaveBeenCalled();
    expect(screen.queryByTestId("document-text")).toBeNull();
  });
});
