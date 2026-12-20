import { ArrowRight } from "lucide-react";

const STORIES = [
  {
    who: "A roofing contractor with six employees",
    before: "A subcontractor’s insurance certificate lapsed in March. Nobody noticed until a job site asked to see it.",
    after: "Every certificate has an expiry date and a reminder. The lapse shows on the Dashboard weeks ahead.",
  },
  {
    who: "An HVAC company with a fleet of trucks",
    before: "Keys, ladders and meters change hands daily. When something goes missing, nobody knows who last had it.",
    after: "Each tool and truck has its own record with its holder and service dates, so “who has the Ford?” is one search.",
  },
  {
    who: "A property manager with forty units",
    before: "Rental registrations, fire inspections and vendor contracts renew on different dates, tracked in three spreadsheets.",
    after: "Every renewal sits in one calendar, and the recurring ones repeat on their own.",
  },
] as const;

/** Short before-and-after stories, so a visitor can spot their own situation. Illustrative scenarios, not customer testimonials. */
export function UseCaseStories() {
  return (
    <section id="stories" className="mx-auto w-full max-w-6xl scroll-mt-4 px-5 pb-14 sm:px-8 sm:pb-20" aria-labelledby="stories-title">
      <p className="mx-auto block w-fit text-sm font-medium text-primary">Sound familiar?</p>
      <h2 id="stories-title" className="mt-3 text-center text-3xl font-semibold leading-tight text-foreground sm:text-5xl sm:leading-tight">Where the paperwork gets in the way</h2>
      <ul className="mt-8 grid gap-4 md:grid-cols-3">
        {STORIES.map((s) => (
          <li key={s.who} className="flex flex-col rounded-2xl border border-foreground/10 bg-white p-6">
            <h3 className="font-semibold">{s.who}</h3>
            <p className="mt-3 text-xs font-semibold uppercase text-amber-700">Before</p>
            <p className="mt-1 text-sm text-foreground/80">{s.before}</p>
            <p className="mt-4 flex items-center gap-1.5 text-xs font-semibold uppercase text-primary"><ArrowRight className="size-3.5" aria-hidden="true" />With AdFlo</p>
            <p className="mt-1 text-sm text-foreground/80">{s.after}</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-center text-xs text-muted-foreground">Example scenarios, not customer testimonials.</p>
    </section>
  );
}
