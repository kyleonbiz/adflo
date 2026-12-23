import Image from "next/image";
import Link from "next/link";
import { CalendarCheck, FileSignature, Inbox, Search } from "lucide-react";
import { CTA_HREF, CTA_LABEL } from "@/lib/marketing/launch";

/** Only what ships today. */
const WORK = [
  { icon: CalendarCheck, title: "The recurring chores", text: "Set them once. They repeat on their own, with due dates and reminders." },
  { icon: Inbox, title: "The documents people send you", text: "Email them to your AdFlo address, then file them with the record they belong to." },
  { icon: FileSignature, title: "The forms and signatures", text: "Send a ready-made form and get it back signed, without printing or scanning." },
  { icon: Search, title: "The “can you find that?”", text: "Search records, vendors, contacts and files from one box." },
];

/** The section for the people who run the office, reached from "For Office Professionals" in the top menu. */
export function OfficeProfessionals() {
  return (
    <section id="office-professionals" className="mx-auto w-full max-w-6xl scroll-mt-4 px-5 pb-14 sm:px-8 sm:pb-20" aria-labelledby="office-title">
      <div className="overflow-hidden rounded-3xl bg-[#0b1530] text-white">
        <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-sm font-medium text-[#8fb8ff]">For Office Professionals</p>
            <h2 id="office-title" className="mt-3 text-balance text-3xl font-semibold leading-tight sm:text-4xl">Less chasing paperwork. More of the day back.</h2>
            <p className="mt-3 text-white/80">For office managers, administrators and operations coordinators: the people everyone asks when something needs finding, signing or renewing.</p>
          </div>
          {/* The app's own task list, cropped to leave out the menu. */}
          <div className="relative hidden aspect-[1184/660] overflow-hidden rounded-xl bg-white sm:block">
            <Image src="/screenshots/routines.png" alt="The AdFlo task list, with sample data: repeating office chores with their due dates" width={1440} height={900} sizes="(min-width: 1024px) 620px, 100vw" className="absolute left-[-21.6%] top-[-29.5%] w-[121.6%] max-w-none" />
          </div>
        </div>
        <ul className="grid gap-px border-t border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
          {WORK.map(({ icon: Icon, title, text }) => (
            <li key={title} className="bg-[#0b1530] p-6">
              <Icon className="size-5 text-[#8fb8ff]" aria-hidden="true" />
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-white/75">{text}</p>
            </li>
          ))}
        </ul>
        <div className="border-t border-white/10 p-6 sm:px-10">
          <Link href={CTA_HREF} className="inline-block rounded-lg bg-white px-5 py-3 text-sm font-medium text-[#0b1530] hover:bg-white/90">{CTA_LABEL}</Link>
        </div>
      </div>
    </section>
  );
}
