"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Pencil } from "lucide-react";
import { STATE_BADGE, STATE_LABEL } from "@/components/invoices/status";
import { useToday } from "@/components/modules/use-today";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ContactCategory } from "@/lib/contacts/types";
import { daysBetween, formatDayLong } from "@/lib/dates";
import { formatMoney, invoiceState } from "@/lib/invoices/logic";
import { contactTimeline, invoicesForContact, projectsLinkedTo, summarizeInvoices, vendorsForContact } from "@/lib/profiles/logic";
import { useDashboardSources } from "@/lib/records/sources";
import { useRecordsLoading } from "@/lib/records/storage";
import { None, NotFoundProfile, ProfileSkeleton, Section, profileLink } from "./parts";
import { PropertyList, RecordBreadcrumb, RecordHeader } from "@/components/records/record-layout";

const CATEGORY_BADGE: Record<ContactCategory, "success" | "default" | "warning" | "muted" | "outline"> = {
  Customer: "success", Lead: "default", Partner: "warning", Vendor: "muted", Other: "outline",
};

/** Everything AdFlo holds about one contact, in one place: their details, notes, invoices and any vendor record that matches. */
export function ContactProfile({ id }: { id: string }) {
  const today = useToday();
  const loading = useRecordsLoading();
  const { contacts, invoices, vendors, projects } = useDashboardSources(today);
  const contact = contacts.find((c) => c.id === id);
  const mine = useMemo(() => (contact ? invoicesForContact(contact, invoices) : []), [contact, invoices]);
  const totals = useMemo(() => (today ? summarizeInvoices(mine, today) : null), [mine, today]);
  const linkedProjects = useMemo(() => (contact ? projectsLinkedTo("contact", contact.name, projects) : []), [contact, projects]);
  const timeline = useMemo(() => (contact ? contactTimeline(contact, mine) : []), [contact, mine]);
  const vendorMatches = useMemo(() => (contact ? vendorsForContact(contact, vendors) : []), [contact, vendors]);

  if (!today || loading) return <ProfileSkeleton />;
  if (!contact || !totals) return <NotFoundProfile what="contact" backHref="/app/contacts" backLabel="All contacts" />;

  const ago = contact.lastContacted ? daysBetween(contact.lastContacted, today) : null;
  return (
    <div className="space-y-4" data-testid="contact-profile">
      <RecordBreadcrumb items={[{ label: "All contacts", href: "/app/contacts" }, { label: contact.name }]} />
      <RecordHeader
        title={contact.name}
        subtitle={contact.company || undefined}
        badges={<Badge variant={CATEGORY_BADGE[contact.category]}>{contact.category}</Badge>}
        actions={<Button asChild variant="outline" size="sm"><Link href={`/app/contacts?q=${encodeURIComponent(contact.name)}`}><Pencil /> Edit in Contacts</Link></Button>}
      />

      <PropertyList groups={[{ title: "Details", rows: [
          { label: "Email", value: contact.email ? <a href={`mailto:${contact.email}`} className={`text-primary ${profileLink}`}>{contact.email}</a> : "None" },
          { label: "Phone", value: contact.phone ? <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className={`text-primary ${profileLink}`}>{contact.phone}</a> : "None" },
          { label: "Last contact", value: contact.lastContacted ? `${formatDayLong(contact.lastContacted)} (${ago === 0 ? "today" : `${ago} day${ago === 1 ? "" : "s"} ago`})` : "Never contacted" },
          { label: "Added", value: formatDayLong(contact.createdOn) },
        ]}]} />

      <Section title="Notes">
        {contact.notes ? <p className="whitespace-pre-line text-sm">{contact.notes}</p> : <None>No notes. Add some under Edit in Contacts.</None>}
      </Section>

      <Section title="Invoices" count={mine.length} testId="contact-invoices">
        {mine.length === 0 ? <None>No invoices for this contact yet. Invoices match by email address or by the client name.</None> : (
          <>
            <dl className="mb-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div><dt className="text-xs text-muted-foreground">Billed</dt><dd className="font-medium">{formatMoney(totals.billedCents)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Paid</dt><dd className="font-medium">{formatMoney(totals.paidCents)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Outstanding</dt><dd className="font-medium">{formatMoney(totals.outstandingCents)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Overdue</dt><dd className="font-medium">{totals.overdue}</dd></div>
            </dl>
            <ul className="divide-y">
              {mine.map((i) => {
                const state = invoiceState(i, today);
                return (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <Link href={`/app/invoices?q=${encodeURIComponent(i.number)}`} className={`font-medium ${profileLink}`}>{i.number}</Link>
                      <Badge variant={STATE_BADGE[state]}>{STATE_LABEL[state]}</Badge>
                    </span>
                    <span className="text-muted-foreground">Due {formatDayLong(i.dueOn)}</span>
                    <span className="font-medium tabular-nums">{formatMoney(i.amountCents)}</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Section>

      <Section title="Timeline" count={timeline.length} testId="contact-timeline">
        <ol className="space-y-1.5 text-sm">
          {timeline.map((e, i) => (
            <li key={i} className="flex flex-wrap items-baseline justify-between gap-2">
              {e.href ? <Link href={e.href} className={`${profileLink} text-primary`}>{e.text}</Link> : <span>{e.text}</span>}
              <time dateTime={e.on} className="text-xs text-muted-foreground">{formatDayLong(e.on.slice(0, 10))}</time>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Projects" count={linkedProjects.length} testId="contact-projects">
        {linkedProjects.length === 0 ? <None>No projects linked to this contact. Link one from the project form.</None> : (
          <ul className="divide-y text-sm">
            {linkedProjects.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link href="/app/projects?view=projects" className={`font-medium ${profileLink}`}>{p.name}</Link>
                <span className="text-muted-foreground">{p.tasks.filter((t) => t.done).length} of {p.tasks.length} tasks done</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Documents">
        <p className="text-sm"><Link href={`/app?q=${encodeURIComponent(contact.name)}`} className={`text-primary ${profileLink}`}>Find documents that mention {contact.name}</Link></p>
      </Section>

      {vendorMatches.length > 0 && (
        <Section title="Also a vendor" count={vendorMatches.length}>
          <ul className="space-y-1 text-sm">
            {vendorMatches.map((v) => <li key={v.id}><Link href={`/app/vendors/${v.id}`} className={`text-primary ${profileLink}`}>{v.name}</Link></li>)}
          </ul>
        </Section>
      )}
    </div>
  );
}
