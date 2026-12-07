import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { isEmail, normalizeEmail, tokenMatches, UNSUBSCRIBE_SECRET_ENV } from "@/lib/marketing/unsubscribe";

export const metadata: Metadata = {
  title: "Unsubscribe",
  robots: { index: false, follow: false },
};

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ e?: string; t?: string; status?: string }> }) {
  const { e = "", t = "", status } = await searchParams;
  const email = normalizeEmail(e);
  const valid = isEmail(email) && tokenMatches(email, t, process.env[UNSUBSCRIBE_SECRET_ENV]);

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center px-4 py-4 sm:px-6">
        <Brand wordmark href="/" className="w-28 sm:w-32" />
      </header>
      <main className="mx-auto max-w-xl px-4 pb-20 pt-10 sm:px-6">
        {status === "done" ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight">You are unsubscribed</h1>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              You will not receive AdFlo launch or marketing emails. Emails about an account you use are not affected.
            </p>
          </>
        ) : status === "error" ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight">We could not save that</h1>
            <p className="mt-3 leading-relaxed text-muted-foreground">Please try the link again. If it still fails, email support@adflo.pro and we will remove you by hand.</p>
          </>
        ) : valid ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight">Unsubscribe from AdFlo emails?</h1>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">{email}</span> will stop receiving AdFlo launch and marketing emails.
            </p>
            <form method="post" action="/api/unsubscribe" className="mt-6">
              <input type="hidden" name="email" value={email} />
              <input type="hidden" name="t" value={t} />
              <button type="submit" className="rounded-lg bg-primary px-5 py-3 font-medium text-white shadow-sm transition-colors hover:bg-[#1757c2]">Unsubscribe</button>
            </form>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-semibold tracking-tight">This link is not valid</h1>
            <p className="mt-3 leading-relaxed text-muted-foreground">Open the unsubscribe link from the email again. If it still does not work, email support@adflo.pro.</p>
          </>
        )}
      </main>
    </div>
  );
}
