import Link from "next/link";
import { ArrowRight, BookOpen, Lightbulb } from "lucide-react";
import { MODULE_ICONS } from "@/components/modules/module-icons";
import guide from "@/lib/help/guide.json";

type Scene = { path: string; click?: string; caption: string; seconds: number };
type Guide = { id: string; section: string; title: string; href: string; summary: string; why: string; steps: string[]; tip: string; scenes: Scene[] };
type Section = { id: string; title: string; intro: string };

const SECTIONS = guide.sections as Section[];
const GUIDES = guide.guides as Guide[];

/** Guide text marks button names as **Name**; they are shown in bold so the reader knows what to look for on screen. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 === 1 ? <strong key={i} className="font-semibold text-foreground">{part}</strong> : part))}
    </>
  );
}

/**
 * The setup guide on Help: a short lesson for each step of setting up the account and for each module, written so
 * someone new to computers can follow it: what it is, why it helps, a narrated and captioned video, numbered steps and
 * one tip. Videos and caption files are written by scripts/record-guide-videos.mjs into public/guide.
 */
export function SetupGuide() {
  return (
    <section aria-labelledby="setup-guide-title" id="setup-guide" className="space-y-6">
      <div className="rounded-2xl border bg-card p-6 shadow-panel">
        <h2 id="setup-guide-title" className="text-base font-semibold">Setup guide</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Start with Get started, one guide at a time. Then pick any part of AdFlo you want to learn. Each guide tells you what it
          is, why it helps, and exactly what to click. Watch the short video, or just follow the numbered steps.
        </p>
        <nav aria-label="Guides on this page" className="mt-5 space-y-6">
          {SECTIONS.map((s, si) => {
            const items = GUIDES.filter((g) => g.section === s.id);
            const numbered = si === 0;
            return (
              <div key={s.id}>
                <div className="flex items-baseline justify-between border-b pb-2">
                  <p className="text-sm font-semibold">{s.title}</p>
                  <p className="text-xs text-muted-foreground">{items.length} guides</p>
                </div>
                <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {items.map((g, i) => {
                    const Icon = MODULE_ICONS[g.id] ?? BookOpen;
                    return (
                      <li key={g.id}>
                        <a
                          href={`#guide-${g.id}`}
                          className="group flex h-11 items-center gap-3 rounded-lg border bg-background px-3 text-sm font-medium outline-none transition-colors hover:border-primary/40 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-md bg-brand-blue/10 text-xs font-semibold text-brand-blue">
                            {numbered ? i + 1 : <Icon className="size-4" />}
                          </span>
                          <span className="truncate">{g.title}</span>
                          <ArrowRight className="ml-auto size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>
      </div>

      {SECTIONS.map((s) => (
        <div key={s.id} className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold tracking-tight">{s.title}</h3>
            <p className="text-sm text-muted-foreground">{s.intro}</p>
          </div>
          {GUIDES.filter((g) => g.section === s.id).map((g) => (
            <GuideCard key={g.id} guide={g} />
          ))}
        </div>
      ))}
    </section>
  );
}

function GuideCard({ guide: g }: { guide: Guide }) {
  const opensInApp = g.href.startsWith("/app");
  return (
    <article id={`guide-${g.id}`} aria-labelledby={`guide-${g.id}-title`} className="scroll-mt-6 space-y-5 rounded-2xl border bg-card p-6 shadow-panel">
      <div>
        <h4 id={`guide-${g.id}-title`} className="text-lg font-semibold">{g.title}</h4>
        <dl className="mt-3 space-y-3 text-[0.95rem] leading-relaxed">
          <div>
            <dt className="text-sm font-semibold">What is it?</dt>
            <dd className="text-muted-foreground">{g.summary}</dd>
          </div>
          <div>
            <dt className="text-sm font-semibold">Why does it help?</dt>
            <dd className="text-muted-foreground">{g.why}</dd>
          </div>
        </dl>
      </div>
      <video
        controls
        preload="none"
        playsInline
        poster={`/guide/${g.id}.jpg`}
        aria-label={`${g.title} video`}
        className="aspect-[16/10] w-full rounded-xl border bg-black"
      >
        <source src={`/guide/${g.id}.mp4`} type="video/mp4" />
        <track kind="captions" src={`/guide/${g.id}.vtt`} srcLang="en" label="English" default />
        Your browser cannot play this video. The steps below cover the same things.
      </video>
      <div>
        <h5 className="text-sm font-semibold">How to do it</h5>
        <ol className="mt-3 space-y-3">
          {g.steps.map((step, i) => (
            <li key={step} className="flex gap-3 text-[0.95rem] leading-relaxed">
              <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-blue/10 text-sm font-semibold text-brand-blue">{i + 1}</span>
              <span className="pt-0.5"><span className="sr-only">Step {i + 1}: </span><Rich text={step} /></span>
            </li>
          ))}
        </ol>
      </div>
      <aside aria-label="Tip" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-[0.95rem] leading-relaxed text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
        <Lightbulb className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
        <p><span className="font-semibold">Tip: </span><Rich text={g.tip} /></p>
      </aside>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-primary hover:underline">Read what the video says</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            {g.scenes.map((sc) => (
              <li key={sc.caption}>{sc.caption}</li>
            ))}
          </ul>
        </details>
        {opensInApp && (
          <Link href={g.href} className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring">
            Try it: open {g.title}
          </Link>
        )}
      </div>
    </article>
  );
}
