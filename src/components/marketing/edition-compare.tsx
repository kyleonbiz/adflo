import { Check, Minus } from "lucide-react";
import { SEAT_CENTS, TIERS } from "@/lib/control/tiers";

const [AI, STANDARD] = TIERS;

/** [feature, in Standard, in AI]. Standard is the complete platform; AI adds Addy and the AI-assisted workflows. */
const ROWS: [string, boolean, boolean][] = [
  ["Compliance tracking and renewal reminders", true, true],
  ["Invoices and expense administration", true, true],
  ["E-Files, Inbox and administrative records", true, true],
  ["Equipment and asset tracking", true, true],
  ["Vendors, contacts, forms and signing", true, true],
  ["Workflows, tasks, reporting and activity history", true, true],
  ["Addy, the built-in assistant", false, true],
  ["AI-assisted document processing, including OCR of photos and scans", false, true],
  ["AI-assisted reporting and natural-language questions", false, true],
  ["Priority support", false, true],
];

const Mark = ({ on }: { on: boolean }) => on
  ? <><Check className="mx-auto size-4 text-primary" aria-hidden="true" /><span className="sr-only">Included</span></>
  : <><Minus className="mx-auto size-4 text-muted-foreground/60" aria-hidden="true" /><span className="sr-only">Not included</span></>;

/** Side-by-side comparison of the two editions, so a buyer can see the difference without reading two lists. */
export function EditionCompare() {
  return (
    <div className="mt-8 overflow-hidden rounded-2xl border border-foreground/10 bg-white">
      <h3 className="border-b px-5 py-4 text-lg font-semibold">Compare editions</h3>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[30rem] text-left text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-5 py-3 font-medium"><span className="sr-only">Feature</span></th>
              <th scope="col" className="w-32 px-3 py-3 text-center font-semibold text-foreground">Standard<br /><span className="font-normal text-muted-foreground">${STANDARD.limits.priceCents / 100}/mo</span></th>
              <th scope="col" className="w-32 px-3 py-3 text-center font-semibold text-foreground">AI<br /><span className="font-normal text-muted-foreground">${AI.limits.priceCents / 100}/mo</span></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {ROWS.map(([name, std, ai]) => (
              <tr key={name}>
                <th scope="row" className="px-5 py-3 font-normal text-foreground/85">{name}</th>
                <td className="px-3 py-3 text-center"><Mark on={std} /></td>
                <td className="px-3 py-3 text-center"><Mark on={ai} /></td>
              </tr>
            ))}
            <tr>
              <th scope="row" className="px-5 py-3 font-normal text-foreground/85">Storage</th>
              <td className="px-3 py-3 text-center">{STANDARD.limits.storageGb} GB</td>
              <td className="px-3 py-3 text-center">{AI.limits.storageGb} GB</td>
            </tr>
            <tr>
              <th scope="row" className="px-5 py-3 font-normal text-foreground/85">Your seat is included; each extra seat</th>
              <td className="px-3 py-3 text-center">${SEAT_CENTS / 100}/mo</td>
              <td className="px-3 py-3 text-center">${SEAT_CENTS / 100}/mo</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
