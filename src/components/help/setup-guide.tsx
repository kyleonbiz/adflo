import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { MODULE_ICONS } from "@/components/modules/module-icons";
import guide from "@/lib/help/guide.json";

type Scene = { path: string; click?: string; caption: string; seconds: number };
type Guide = { id: string; section: string; title: string; href: string; summary: string; steps: string[]; scenes: Scene[] };
type Section = { id: string; title: string; intro: string };

const SECTIONS = guide.sections as Section[];
const GUIDES = guide.guides as Guide[];

/**
 * The setup guide on Help: a numbered list and a narrated, captioned video for each step of setting up the account and
 * for each module. Videos and caption files are written by scripts/record-guide-videos.mjs into public/guide.
 */
export function SetupGuide() {
  return (
    <section aria-labelledby="setup-guide-title" id="setup-guide" className="space-y-6">
      <div className="rounded-2xl border bg-card p-6 shadow-panel">
        <h2 id="setup-guide-title" className="text-base font-semibold">Setup guide</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Set up your account in the order below, then open the guide for any module. Each guide has a short video with a voice-over
          and captions, and a numbered list of steps.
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
    <article id={`guide-${g.id}`} aria-labelledby={`guide-${g.id}-title`} className="scroll-mt-6 space-y-4 rounded-2xl border bg-card p-6 shadow-panel">
      <div>
        <h4 id={`guide-${g.id}-title`} className="text-base font-semibold">{g.title}</h4>
        <p className="mt-1 text-sm text-muted-foreground">{g.summary}</p>
      </div>
      <video
        controls
        preload="none"
        playsInline
        poster={`/guide/${g.id}.jpg`}
        aria-label={`${g.title} video`}
        className="w-full rounded-xl border bg-black"
      >
        <source src={`/guide/${g.id}.mp4`} type="video/mp4" />
        <track kind="captions" src={`/guide/${g.id}.vtt`} srcLang="en" label="English" default />
        Your browser cannot play this video. The steps below cover the same things.
      </video>
      <div>
        <h5 className="text-sm font-semibold">Steps</h5>
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm">
          {g.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-primary hover:underline">Read the captions</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
          {g.scenes.map((sc) => (
            <li key={sc.caption}>{sc.caption}</li>
          ))}
        </ul>
      </details>
      {opensInApp && (
        <Link href={g.href} className="inline-flex h-9 items-center rounded-md border px-4 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
          Open {g.title}
        </Link>
      )}
    </article>
  );
}
