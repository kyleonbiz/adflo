import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { loadLegalDocument } from "@/lib/legal/load";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The terms that apply when you use AdFlo, the Administrative Operations Platform for contractors and property managers.",
  alternates: { canonical: "/terms" },
};
export const dynamic = "force-dynamic";

export default async function TermsPage() {
  return <LegalPage title="Terms of Service" doc={await loadLegalDocument("terms")} current="terms" />;
}
