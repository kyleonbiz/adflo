import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalPage } from "@/components/legal/legal-page";
import { LEGAL_DOCS, legalDoc } from "@/lib/legal/documents";
import { loadLegalDocument } from "@/lib/legal/load";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return LEGAL_DOCS.filter((d) => d.slug !== "terms").map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: PageProps<"/terms/[slug]">): Promise<Metadata> {
  const doc = legalDoc((await params).slug);
  return { title: doc?.title ?? "Terms" };
}

export default async function LegalDocumentPage({ params }: PageProps<"/terms/[slug]">) {
  const slug = (await params).slug;
  const meta = legalDoc(slug);
  if (!meta || slug === "terms") notFound(); // only the listed documents, and the Terms of Service live at /terms
  return <LegalPage title={meta.title} doc={await loadLegalDocument(slug)} current={slug} />;
}
