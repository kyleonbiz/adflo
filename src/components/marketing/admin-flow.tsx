"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "muted" | "blue" | "amber" | "green" | "brand";

/** The three parts of the story the diagram tells: where admin comes from, where it jams, and how AdFlo keeps it moving. */
interface Step {
  id: "tree" | "bottleneck" | "flow";
  tab: string;
  lead: string;
  rest: string;
  hub: { label: string; sub: string; tone: Tone };
  line: string;
  leftLabel: string;
  leftTone: Tone;
  connectors: [string, string];
  bottomTitle: string;
  bottom: string[];
  bottomTone: Tone;
  outTitle: string;
  out: string[];
  outTone: Tone;
  summary: string;
}

const BRANCHES = ["Licenses", "Insurance", "Vendors", "Invoices", "Equipment", "Forms"];
const SYSTEMS = ["Accounting", "Payroll", "Construction"];

const STEPS: Step[] = [
  {
    id: "tree", tab: "The work tree",
    lead: "Admin grows like a tree.",
    rest: "Every part of the business, from licenses and insurance to vendors, invoices, equipment and forms, sends out its own branch of paperwork, deadlines and people to chase.",
    hub: { label: "Your business", sub: "all branches", tone: "blue" },
    line: "#5d70c7",
    leftLabel: "Separate", leftTone: "muted",
    connectors: ["Deadlines", "Documents"],
    bottomTitle: "Daily routine", bottom: ["Remember", "Chase", "Find files", "Retype", "Hope"], bottomTone: "muted",
    outTitle: "Needs", out: ["On time", "Organized", "Moving"], outTone: "muted",
    summary: "Admin branches from licenses, insurance, vendors, invoices, equipment and forms into your business, each with its own deadlines and documents.",
  },
  {
    id: "bottleneck", tab: "The bottleneck",
    lead: "Then it all lands on one desk.",
    rest: "Branches that should be simple become one person remembering, chasing and filing by hand. Accounting, payroll and field software are not built for it, so deadlines slip and work waits.",
    hub: { label: "You", sub: "bottleneck", tone: "amber" },
    line: "#f59e0b",
    leftLabel: "No admin", leftTone: "muted",
    connectors: ["Pile-up", "Lost files"],
    bottomTitle: "Daily routine", bottom: ["Remember", "Chase", "Find files", "Retype", "Hope"], bottomTone: "amber",
    outTitle: "Result", out: ["Late renewals", "Lost files", "Waiting"], outTone: "amber",
    summary: "All of the admin lands on one person, who remembers, chases and files by hand. The result is missed renewals, lost files and work waiting.",
  },
  {
    id: "flow", tab: "With AdFlo",
    lead: "AdFlo is the administrative layer.",
    rest: "It sits alongside accounting, payroll and construction management software, tracks every branch, and moves the paperwork through remind, collect, file, approve and report, so work flows without a bottleneck.",
    hub: { label: "AdFlo", sub: "admin layer", tone: "brand" },
    line: "#6f9bff",
    leftLabel: "Alongside", leftTone: "blue",
    connectors: ["Tracked", "Filed"],
    bottomTitle: "AdFlo flow", bottom: ["Remind", "Collect", "File", "Approve", "Report"], bottomTone: "brand",
    outTitle: "Result", out: ["On time", "One place", "Less chasing"], outTone: "green",
    summary: "AdFlo sits alongside accounting, payroll and construction software, tracks every branch, and moves paperwork through remind, collect, file, approve and report. Renewals arrive on time, records live in one place and there is less chasing.",
  },
];

const FILL: Record<Tone, string> = { muted: "#243468", blue: "#2f48bd", amber: "#b45309", green: "#0f766e", brand: "#4f3df5" };
const HUB_FILL: Record<Tone, string> = { muted: "#243468", blue: "#2a3f9c", amber: "#c2570a", green: "#0f766e", brand: "url(#adflo-hub)" };
const GROUP = "#070d26";
const GROUP_EDGE = "#1d2b66";
const T = { transition: "fill .45s ease, stroke .45s ease, opacity .45s ease" } as const;

function Chip({ x, y, w, h = 34, label, tone, size = 19 }: { x: number; y: number; w: number; h?: number; label: string; tone: Tone; size?: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={FILL[tone]} style={T} />
      <text x={x + w / 2} y={y + h / 2} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={size} fontWeight={900} stroke="#fff" strokeWidth={0.7} strokeLinejoin="round">{label}</text>
    </g>
  );
}

function Group({ x, y, w, h, caption }: { x: number; y: number; w: number; h: number; caption: string }) {
  return (
    <g>
      <text x={x} y={y - 8} fill="#8da0e6" fontSize={17} fontWeight={900} letterSpacing="0.06em">{caption.toUpperCase()}</text>
      <rect x={x} y={y} width={w} height={h} rx={12} fill={GROUP} stroke={GROUP_EDGE} />
    </g>
  );
}

/** A dotted connector. In the last step it also carries dots along it, to show work moving. */
function Line({ d, color, moving }: { d: string; color: string; moving: boolean }) {
  return (
    <g>
      <path d={d} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" className={moving ? "flow-line" : "flow-static"} style={T} />
      {moving && <circle r={5.5} fill="#e3edff" className="flow-dot"><animateMotion dur="2.6s" repeatCount="indefinite" path={d} /></circle>}
    </g>
  );
}

function Diagram({ step }: { step: Step }) {
  const moving = step.id === "flow";
  const hub = step.hub;
  return (
    <svg viewBox="0 0 1000 480" role="img" aria-label={step.summary} className="hidden h-auto w-full lg:block" data-testid="admin-flow-diagram">
      <defs>
        <linearGradient id="adflo-hub" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#31a8ff" /><stop offset="0.55" stopColor="#4f3df5" /><stop offset="1" stopColor="#9654f4" />
        </linearGradient>
        <filter id="hub-glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="14" /></filter>
      </defs>

      {/* connectors, drawn first so the boxes sit on top */}
      <Line d="M330 92 V196 H470 V216" color={step.line} moving={moving} />
      <Line d="M670 92 V196 H530 V216" color={step.line} moving={moving} />
      <Line d="M200 264 H420" color={step.line} moving={moving} />
      <Line d="M580 264 H800" color={step.line} moving={moving} />
      <Line d="M500 312 V396" color={step.line} moving={moving} />

      <Group x={100} y={28} w={800} h={64} caption="Where it comes from" />
      {BRANCHES.map((b, i) => <Chip key={b} x={114 + i * 131} y={40} w={123} h={40} label={b} tone="blue" />)}
      <Chip x={266} y={121} w={128} h={34} label={step.connectors[0]} tone="brand" size={19} />
      <Chip x={606} y={121} w={128} h={34} label={step.connectors[1]} tone="brand" size={19} />

      <Group x={8} y={210} w={196} h={132} caption="Other systems" />
      {SYSTEMS.map((s, i) => <Chip key={s} x={20} y={222 + i * 40} w={172} h={34} label={s} tone="muted" size={19} />)}
      <Chip x={236} y={247} w={160} h={34} label={step.leftLabel} tone={step.leftTone === "muted" ? "muted" : "brand"} size={19} />

      <Group x={796} y={210} w={196} h={132} caption={step.outTitle} />
      {step.out.map((o, i) => <Chip key={o} x={808} y={222 + i * 40} w={172} h={34} label={o} tone={step.outTone} size={19} />)}
      <Chip x={630} y={247} w={110} h={34} label="Leads to" tone="muted" size={19} />

      {/* the hub: the middle of the story */}
      {hub.tone === "amber" && <rect x={420} y={216} width={160} height={96} rx={14} fill="#f59e0b" opacity={0.45} filter="url(#hub-glow)" />}
      {hub.tone === "brand" && <rect x={420} y={216} width={160} height={96} rx={14} fill="#4f3df5" opacity={0.5} filter="url(#hub-glow)" />}
      <rect x={420} y={216} width={160} height={96} rx={14} fill={HUB_FILL[hub.tone]} stroke="#ffffff22" style={T} />
      <text x={500} y={256} textAnchor="middle" fill="#fff" fontSize={hub.label.length > 6 ? 26 : 38} fontWeight={900} stroke="#fff" strokeWidth={1} strokeLinejoin="round">{hub.label}</text>
      <text x={500} y={289} textAnchor="middle" fill="#ffffffee" fontSize={18} fontWeight={900} stroke="#ffffffee" strokeWidth={0.6}>{hub.sub}</text>

      <Chip x={430} y={339} w={140} h={34} label="Workflow" tone="brand" size={19} />
      <Group x={100} y={396} w={800} h={64} caption={step.bottomTitle} />
      {step.bottom.map((b, i) => <Chip key={`${step.id}-${b}`} x={114 + i * 157} y={408} w={147} h={40} label={b} tone={step.bottomTone} />)}
    </svg>
  );
}

/** The same story as a top-to-bottom list, for narrow screens where the diagram would be too small to read. */
function Stacked({ step }: { step: Step }) {
  const row = (title: string, items: string[], tone: Tone) => (
    <div className="rounded-xl border border-[#1d2b66] bg-[#070d26] p-3">
      <p className="mb-2 text-xs font-extrabold uppercase tracking-[0.08em] text-[#8da0e6]">{title}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((i) => <span key={i} className="rounded-md px-3 py-1.5 text-sm font-bold text-white" style={{ background: FILL[tone] }}>{i}</span>)}
      </div>
    </div>
  );
  const arrow = <ArrowDown className="mx-auto size-4 text-[#6f9bff]" aria-hidden />;
  return (
    <div className="space-y-2 lg:hidden" data-testid="admin-flow-stacked">
      {row("Where it comes from", BRANCHES, "blue")}
      {arrow}
      <div className="rounded-xl px-4 py-3 text-center text-white" style={{ background: step.hub.tone === "brand" ? "linear-gradient(135deg,#31a8ff,#4f3df5 55%,#9654f4)" : HUB_FILL[step.hub.tone] }}>
        <p className="text-xl font-extrabold">{step.hub.label}</p>
        <p className="text-sm font-semibold opacity-90">{step.hub.sub}</p>
      </div>
      <p className="text-center text-sm text-[#9fb2ee]">{step.leftLabel}: {SYSTEMS.join(", ")}</p>
      {arrow}
      {row(step.bottomTitle, step.bottom, step.bottomTone)}
      {arrow}
      {row(step.outTitle, step.out, step.outTone)}
    </div>
  );
}

/**
 * The landing page's explanation of admin, in three steps you can click through (and that play on their own the first
 * time the section comes into view): the work tree, the bottleneck, and how AdFlo keeps the work flowing.
 */
export function AdminFlow() {
  const [index, setIndex] = useState(0);
  const touched = useRef(false);
  const root = useRef<HTMLElement>(null);
  const step = STEPS[index]!;

  // Until someone clicks, step through the story once the section is on screen. People who prefer less motion get no autoplay.
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver(([entry]) => {
      window.clearInterval(timer);
      if (entry?.isIntersecting && !touched.current) timer = setInterval(() => { if (touched.current) { window.clearInterval(timer); return; } setIndex((i) => (i + 1) % STEPS.length); }, 6500);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); window.clearInterval(timer); };
  }, []);

  const choose = (i: number) => { touched.current = true; setIndex(i); };
  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (i + (e.key === "ArrowRight" ? 1 : STEPS.length - 1)) % STEPS.length;
    choose(next);
    document.getElementById(`admin-flow-tab-${STEPS[next]!.id}`)?.focus();
  };

  return (
    <section id="how-admin-flows" ref={root} className="mx-auto w-full max-w-6xl scroll-mt-4 px-5 pb-12 sm:px-8 sm:pb-16" aria-labelledby="admin-flow-title">
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#04081c] p-4 text-white shadow-xl sm:p-8">
        <p className="text-sm font-semibold text-[#6f9bff]">How admin flows</p>
        <h2 id="admin-flow-title" className="sr-only">How admin work grows, where it jams, and how AdFlo keeps it moving</h2>

        <div role="tablist" aria-label="Steps" className="mt-3 grid w-full grid-cols-3 gap-1 rounded-full border border-white/15 bg-white/5 p-1 sm:inline-flex sm:w-auto">
          {STEPS.map((s, i) => (
            <button
              key={s.id} id={`admin-flow-tab-${s.id}`} role="tab" type="button" aria-selected={index === i} aria-controls="admin-flow-panel" tabIndex={index === i ? 0 : -1}
              onClick={() => choose(i)} onKeyDown={(e) => onKey(e, i)}
              className={cn("min-h-11 whitespace-nowrap rounded-full px-2 py-1.5 text-[13px] font-semibold outline-none sm:px-4 sm:text-sm transition-colors focus-visible:ring-2 focus-visible:ring-[#6f9bff]", index === i ? "bg-white text-[#04081c]" : "text-white/75 hover:text-white")}
            >
              <span className="mr-1.5 hidden opacity-60 sm:inline">{i + 1}</span>{s.tab}
            </button>
          ))}
        </div>

        <div id="admin-flow-panel" role="tabpanel" aria-labelledby={`admin-flow-tab-${step.id}`} aria-live="polite">
          <p className="mt-4 max-w-3xl text-lg font-medium leading-snug tracking-tight sm:mt-5 sm:text-2xl">
            <span className="text-white">{step.lead} </span>
            <span className="text-[#7f9be0]">{step.rest}</span>
          </p>
          <div className="mt-5 rounded-2xl bg-[radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:16px_16px] md:p-2">
            <Diagram step={step} />
            <Stacked step={step} />
          </div>
        </div>
      </div>
    </section>
  );
}
