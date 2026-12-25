"use client";

import Link from "next/link";
import { useToday } from "@/components/modules/use-today";
import { Skeleton } from "@/components/ui/skeleton";
import { licensesFor, paperworkFor, PRESETS, projectsFor } from "@/lib/setup/industries";
import { useSetupConfig } from "@/lib/setup/storage";
import type { Industry } from "@/lib/setup/types";

const MAX_NAMES = 4;

/** A short list of names, with the rest counted. */
function names(items: string[]): string {
  if (items.length <= MAX_NAMES) return items.join(", ");
  return `${items.slice(0, MAX_NAMES).join(", ")}, and ${items.length - MAX_NAMES} more`;
}

/**
 * "How AdFlo works for your industry". Everything shown comes from the same industry presets and template libraries
 * that guided setup uses, so it always matches what AdFlo would set up for that industry.
 */
export function IndustryGuide() {
  const ready = useToday();
  const setup = useSetupConfig();
  if (!ready) return <Skeleton className="h-64 rounded-2xl" aria-busy="true" />;

  const industry = setup?.business.industry ?? "";
  const isKnown = industry !== "" && industry in PRESETS;

  return (
    <section aria-labelledby="industry-guide-title" className="rounded-2xl border bg-card p-6 shadow-panel">
      <h2 id="industry-guide-title" className="text-base font-semibold">
        {isKnown && industry !== "Other" ? `How AdFlo works for ${industry.toLowerCase()} businesses` : "How AdFlo works for your business"}
      </h2>
      {!isKnown ? (
        <p className="mt-1 text-sm text-muted-foreground">
          Pick your industry in{" "}
          <Link href="/app/setup?tab=profile" className="font-medium text-primary hover:underline">Business profile</Link>{" "}
          and AdFlo will show you the licenses, forms and reminders it sets up for your kind of business.
        </p>
      ) : (
        <Guide industry={industry as Industry} />
      )}
    </section>
  );
}

function Guide({ industry }: { industry: Industry }) {
  const preset = PRESETS[industry];
  const licenses = licensesFor(industry).map((t) => t.name);
  const forms = paperworkFor(industry).map((p) => p.form.name);
  const projects = projectsFor(industry).map((t) => t.name);
  const signOff = preset.chains.requests;

  const rows: { label: string; value: string }[] = [
    { label: "Licenses to keep up to date", value: licenses.length ? `${licenses.length} to track, like ${names(licenses)}` : "None for this industry" },
    { label: "Forms ready to use", value: forms.length ? `${forms.length} forms, like ${names(forms)}` : "None for this industry" },
    { label: "Papers each vendor gives you", value: preset.vendorDocs.length ? preset.vendorDocs.join(", ") : "None set for this industry" },
    { label: "Ready-made project plans", value: projects.length ? names(projects) : "None for this industry" },
    { label: "When reminders start", value: `${preset.leadDays} days before each due date` },
    { label: "Who says yes to requests", value: signOff.length ? signOff.join(", then ") : "One person, unless you add more" },
  ];

  return (
    <>
      <p className="mt-1 text-sm text-muted-foreground">AdFlo gets these ready for your kind of business, so you do not have to. You can change any of them later.</p>
      <dl className="mt-4 divide-y text-sm">
        {rows.map((r) => (
          <div key={r.label} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
            <dt className="font-medium">{r.label}</dt>
            <dd className="text-muted-foreground">{r.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">
        Not your industry?{" "}
        <Link href="/app/setup?tab=profile" className="font-medium text-primary hover:underline">Change it in Business profile</Link>.
      </p>
    </>
  );
}
