import type { DocumentService } from "../service";
import type { MemoryRepository, MemoryStorage } from "../memory/store";
import { DEV_WORKSPACE_ID } from "../memory/workspace";
import type { Category } from "../types";

/**
 * Sample E-Files for the browser preview, loaded with the Contractor sample set (Settings > Demo data).
 * Each file is a one-page PDF with a line of text, so names, folders, previews and search all work.
 */
const DOCUMENTS: { folder: string; category: Category; name: string; body: string }[] = [
  { folder: "Invoices", category: "invoice", name: "Summit Concrete invoice 4471.pdf", body: "Summit Concrete\nInvoice 4471\nDriveway pour, 14 cubic yards, Oakmont lot 2\nAmount due $3,840.00, net 30" },
  { folder: "Invoices", category: "invoice", name: "Brightline Lumber invoice 88213.pdf", body: "Brightline Lumber\nInvoice 88213\nFraming lumber and roofing underlayment, Building C\nAmount due $6,215.40, net 30" },
  { folder: "Invoices", category: "invoice", name: "Blue Ridge Electric invoice BRE-2231.pdf", body: "Blue Ridge Electric\nInvoice BRE-2231\nRough-in wiring, Whitfield kitchen\nAmount due $2,480.00, net 30" },
  { folder: "Licenses", category: "license", name: "State contractor license CL-882140.pdf", body: "State Contractors Board\nLicense CL-882140\nNorthline Roofing & Remodeling\nRenewal due in 26 days" },
  { folder: "Licenses", category: "license", name: "City business license BL-20418.pdf", body: "City Clerk\nBusiness license BL-20418\nNorthline Roofing & Remodeling\nExpired. Renewal application is outstanding." },
  { folder: "Insurance", category: "insurance", name: "General liability certificate 2026-27.pdf", body: "Travelers\nCertificate of liability insurance\nPolicy GL-4471920\nRenews in 18 days" },
  { folder: "Insurance", category: "insurance", name: "Workers compensation policy WC-5521908.pdf", body: "Liberty Mutual\nWorkers compensation policy WC-5521908\nIn force, renews in 140 days" },
  { folder: "Insurance", category: "insurance", name: "Certificate of insurance - Blue Ridge Electric.pdf", body: "Blue Ridge Electric\nCertificate of insurance\nGeneral liability, expires in 12 days" },
  { folder: "Contracts", category: "contract", name: "Oakmont Property Management roofing agreement.pdf", body: "Oakmont Property Management\nRoof repair agreement, Building C\nScope, schedule and payment terms" },
  { folder: "Contracts", category: "contract", name: "Subcontract - Blue Ridge Electric.pdf", body: "Subcontract between Northline Roofing & Remodeling and Blue Ridge Electric\nElectrical rough-in and final, Whitfield kitchen" },
  { folder: "Contracts", category: "contract", name: "Whitfield kitchen remodel contract.pdf", body: "Whitfield Residence\nKitchen remodel contract\nProgress payments at rough-in, cabinets and final" },
  { folder: "Tax documents", category: "tax", name: "W-9 - Brightline Lumber.pdf", body: "Form W-9\nBrightline Lumber\nTaxpayer identification on file" },
  { folder: "Tax documents", category: "tax", name: "W-9 - Summit Concrete.pdf", body: "Form W-9\nSummit Concrete\nTaxpayer identification on file" },
  { folder: "Warranties", category: "warranty", name: "Carrier HVAC warranty - Oakmont Building C.pdf", body: "Carrier\nRooftop HVAC unit CR-48TC-2291\nCompressor and parts warranty, 1 year remaining" },
  { folder: "Warranties", category: "warranty", name: "Ford F-250 extended warranty.pdf", body: "Ford extended service plan\nVIN 1FTBF2B69NEA10482\nPowertrain coverage" },
  { folder: "Receipts", category: "receipt", name: "Ridgeview Auto Service receipt 0912.pdf", body: "Ridgeview Auto Service\nReceipt 0912\nOil change, tire rotation, brake inspection\nTotal $186.00" },
];

/** A minimal, valid one-page PDF whose text is the given lines (Helvetica, 12 pt). */
function pdfBytes(lines: string[]): Uint8Array {
  const esc = (t: string) => t.replace(/[\\()]/g, (c) => `\\${c}`);
  const text = lines.map((l, i) => `1 0 0 1 56 ${740 - i * 18} Tm (${esc(l)}) Tj`).join("\n");
  const stream = `BT /F1 12 Tf\n${text}\nET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

/** Adds the sample E-Files to the in-browser workspace, the same way an upload does. */
export async function seedContractorDocuments(
  service: DocumentService,
  kit: { repo: MemoryRepository; storage: MemoryStorage },
): Promise<void> {
  const folders = await kit.repo.listFolders(DEV_WORKSPACE_ID);
  for (const d of DOCUMENTS) {
    const bytes = pdfBytes(d.body.split("\n"));
    const init = await service.initiateUpload({
      fileName: d.name,
      size: bytes.byteLength,
      mimeType: "application/pdf",
      folderId: folders.find((f) => f.name === d.folder)?.id ?? null,
      category: d.category,
    });
    const version = await kit.repo.getVersion(DEV_WORKSPACE_ID, init.documentId, init.versionNumber);
    kit.storage.put(version!.storageKey, bytes, version!.mimeType);
    const doc = await service.finalizeUpload(init.documentId, init.versionNumber);
    await service.indexDocument(doc.id, doc.currentVersion).catch(() => null);
  }
}
