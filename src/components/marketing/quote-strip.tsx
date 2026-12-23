import { QUOTES } from "@/lib/marketing/quotes";

const COLS: Record<number, string> = { 1: "", 2: "md:grid-cols-2", 3: "md:grid-cols-3" };

/** Real customer quotes, up to three. Renders nothing until src/lib/marketing/quotes.ts has some. */
export function QuoteStrip() {
  const quotes = QUOTES.slice(0, 3);
  if (!quotes.length) return null;
  return (
    <section className="mx-auto w-full max-w-6xl px-5 pb-14 sm:px-8 sm:pb-20" aria-label="What customers say">
      <ul className={`grid gap-5 ${COLS[quotes.length]}`}>
        {quotes.map((q) => (
          <li key={q.name + q.company} className="rounded-2xl border border-foreground/10 bg-white p-6">
            <blockquote className="text-foreground/90">“{q.text}”</blockquote>
            <p className="mt-4 text-sm"><strong>{q.name}</strong><span className="text-muted-foreground">, {q.role}, {q.company}</span></p>
          </li>
        ))}
      </ul>
    </section>
  );
}
