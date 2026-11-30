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
const SYSTEMS = ["Accounting", "Payroll", "Construction software"];

const STEPS: Step[] = [
  {
    id: "tree", tab: "The work tree",
    lead: "Admin grows like a tree.",
    rest: "Every part of the business, from licenses and insurance to vendors, invoices, equipment and forms, sends out its own branch of paperwork, deadlines and people to chase.",
    hub: { label: "Your business", sub: "every branch", tone: "blue" },
    line: "#5d70c7",
    leftLabel: "Separate tools", leftTone: "muted",
    connectors: ["Deadlines", "Documents"],
    bottomTitle: "The daily routine", bottom: ["Remember", "Chase", "Find the file", "Retype", "Hope"], bottomTone: "muted",
    outTitle: "What it needs", out: ["Nothing missed", "Records on hand", "Work moving"], outTone: "muted",
    summary: "Admin branches from licenses, insurance, vendors, invoices, equipment and forms into your business, each with its own deadlines and documents.",
  },
  {
    id: "bottleneck", tab: "The bottleneck",
    lead: "Then it all lands on one desk.",
    rest: "Branches that should be simple become one person remembering, chasing and filing by hand. Accounting, payroll and field software are not built for it, so deadlines slip and work waits.",
    hub: { label: "You", sub: "the bottleneck", tone: "amber" },
    line: "#f59e0b",
    leftLabel: "Not built for paperwork", leftTone: "muted",
    connectors: ["Deadlines pile up", "Files go missing"],
    bottomTitle: "The daily routine", bottom: ["Remember", "Chase", "Find the file", "Retype", "Hope"], bottomTone: "amber",
    outTitle: "What happens", out: ["Missed renewals", "Lost files", "Waiting on you"], outTone: "amber",
    summary: "All of the admin lands on one person, who remembers, chases and files by hand. The result is missed renewals, lost files and work waiting.",
  },
  {
    id: "flow", tab: "With AdFlo",
    lead: "AdFlo is the administrative layer.",
    rest: "It sits alongside accounting, payroll and construction management software, tracks every branch, and moves the paperwork through remind, collect, file, approve and report, so work flows without a bottleneck.",
    hub: { label: "AdFlo", sub: "the admin layer", tone: "brand" },
    line: "#6f9bff",
    leftLabel: "Works alongside", leftTone: "blue",
    connectors: ["Tracked for you", "Filed for you"],
    bottomTitle: "How AdFlo moves it", bottom: ["Remind", "Collect", "File", "Approve", "Report"], bottomTone: "brand",
    outTitle: "What you get", out: ["Renewals on time", "Records in one place", "Less chasing"], outTone: "green",
    summary: "AdFlo sits alongside accounting, payroll and construction software, tracks every branch, and moves paperwork through remind, collect, file, approve and report. Renewals arrive on time, records live in one place and there is less chasing.",
  },
];

const FILL: Record<Tone, string> = { muted: "#243468", blue: "#2f48bd", amber: "#b45309", green: "#0f766e", brand: "#4f3df5" };
const HUB_FILL: Record<Tone, string> = { muted: "#243468", blue: "#2a3f9c", amber: "#c2570a", green: "#0f766e", brand: "url(#adflo-hub)" };
const GROUP = "#101c45";
const GROUP_EDGE = "#26357a";
const T = { transition: "fill .45s ease, stroke .45s ease, opacity .45s ease" } as const;

function Chip({ x, y, w, h = 34, label, tone, size = 12.5 }: { x: number; y: number; w: number; h?: number; label: string; tone: Tone; size?: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={FILL[tone]} style={T} />
      <text x={x + w / 2} y={y + h / 2} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={size} fontWeight={600}>{label}</text>
    </g>
  );
}

function Group({ x, y, w, h, caption }: { x: number; y: number; w: number; h: number; caption: string }) {
  return (
    <g>
      <text x={x} y={y - 8} fill="#7f93d8" fontSize={10} fontWeight={700} letterSpacing="0.1em">{caption.toUpperCase()}</text>
      <rect x={x} y={y} width={w} height={h} rx={12} fill={GROUP} stroke={GROUP_EDGE} />
    </g>
  );
}

/** A dotted connector. In the last step it also carries dots along it, to show work moving. */
function Line({ d, color, moving }: { d: string; color: string; moving: boolean }) {
  return (
    <g>
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} className={moving ? "flow-line" : "flow-static"} style={T} />
      {moving && <circle r={3.5} fill="#cfe0ff" className="flow-dot"><animateMotion dur="2.6s" repeatCount="indefinite" path={d} /></circle>}
    </g>
  );
}

function Diagram({ step }: { step: Step }) {
  const moving = step.id === "flow";
  const hub = step.hub;
  return (
    <svg viewBox="0 0 1000 480" role="img" aria-label={step.summary} className="hidden h-auto w-full md:block" data-testid="admin-flow-diagram">
      <defs>
        <linearGradient id="adflo-hub" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#31a8ff" /><stop offset="0.55" stopColor="#4f3df5" /><stop offset="1" stopColor="#9654f4" />
        </linearGradient>
        <filter id="hub-glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="14" /></filter>
      </defs>

      {/* connectors, drawn first so the boxes sit on top */}
      <Line d="M330 92 V196 H470 V216" color={step.line} moving={moving} />
      <Line d="M670 92 V196 H530 V216" color={step.line} moving={moving} />
      <Line d="M200 264 H430" color={step.line} moving={moving} />
      <Line d="M570 264 H800" color={step.line} moving={moving} />
      <Line d="M500 312 V396" color={step.line} moving={moving} />

      <Group x={150} y={28} w={700} h={64} caption="Where the admin comes from" />
      {BRANCHES.map((b, i) => <Chip key={b} x={168 + i * 112} y={42} w={100} h={36} label={b} tone="blue" />)}
      <Chip x={272} y={123} w={116} h={30} label={step.connectors[0]} tone="brand" size={11.5} />
      <Chip x={612} y={123} w={116} h={30} label={step.connectors[1]} tone="brand" size={11.5} />

      <Group x={20} y={210} w={180} h={132} caption="Your other systems" />
      {SYSTEMS.map((s, i) => <Chip key={s} x={36} y={222 + i * 40} w={148} h={32} label={s} tone="muted" size={12} />)}
      <Chip x={245} y={249} w={140} h={30} label={step.leftLabel} tone={step.leftTone === "muted" ? "muted" : "brand"} size={11.5} />

      <Group x={800} y={210} w={180} h={132} caption={step.outTitle} />
      {step.out.map((o, i) => <Chip key={o} x={816} y={222 + i * 40} w={148} h={32} label={o} tone={step.outTone} size={12} />)}
      <Chip x={635} y={249} w={100} h={30} label="Outcome" tone="muted" size={11.5} />

      {/* the hub: the middle of the story */}
      {hub.tone === "amber" && <rect x={430} y={216} width={140} height={96} rx={14} fill="#f59e0b" opacity={0.45} filter="url(#hub-glow)" />}
      {hub.tone === "brand" && <rect x={430} y={216} width={140} height={96} rx={14} fill="#4f3df5" opacity={0.5} filter="url(#hub-glow)" />}
      <rect x={430} y={216} width={140} height={96} rx={14} fill={HUB_FILL[hub.tone]} stroke="#ffffff22" style={T} />
      <text x={500} y={258} textAnchor="middle" fill="#fff" fontSize={hub.label.length > 6 ? 17 : 26} fontWeight={700}>{hub.label}</text>
      <text x={500} y={286} textAnchor="middle" fill="#ffffffcc" fontSize={11.5} fontWeight={500}>{hub.sub}</text>

      <Chip x={440} y={341} w={120} h={30} label="Workflow" tone="brand" size={11.5} />
      <Group x={150} y={396} w={700} h={64} caption={step.bottomTitle} />
      {step.bottom.map((b, i) => <Chip key={`${step.id}-${b}`} x={168 + i * 134} y={410} w={118} h={36} label={b} tone={step.bottomTone} />)}
    </svg>
  );
}

/** The same story as a top-to-bottom list, for narrow screens where the diagram would be too small to read. */
function Stacked({ step }: { step: Step }) {
  const row = (title: string, items: string[], tone: Tone) => (
    <div className="rounded-xl border border-[#26357a] bg-[#101c45] p-3">
      <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.1em] text-[#7f93d8]">{title}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((i) => <span key={i} className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-white" style={{ background: FILL[tone] }}>{i}</span>)}
      </div>
    </div>
  );
  const arrow = <ArrowDown className="mx-auto size-4 text-[#6f9bff]" aria-hidden />;
  return (
    <div className="space-y-2 md:hidden" data-testid="admin-flow-stacked">
      {row("Where the admin comes from", BRANCHES, "blue")}
      {arrow}
      <div className="rounded-xl px-4 py-3 text-center text-white" style={{ background: step.hub.tone === "brand" ? "linear-gradient(135deg,#31a8ff,#4f3df5 55%,#9654f4)" : HUB_FILL[step.hub.tone] }}>
        <p className="text-lg font-bold">{step.hub.label}</p>
        <p className="text-xs opacity-80">{step.hub.sub}</p>
      </div>
      <p className="text-center text-xs text-[#9fb2ee]">{step.leftLabel}: {SYSTEMS.join(", ")}</p>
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
    <section id="how-admin-flows" ref={root} className="mx-auto w-full max-w-6xl scroll-mt-4 px-5 pb-14 sm:px-8 sm:pb-20" aria-labelledby="admin-flow-title">
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0b1535] p-5 text-white shadow-xl sm:p-10">
        <p className="text-sm font-semibold text-[#6f9bff]">How admin flows</p>
        <h2 id="admin-flow-title" className="sr-only">How admin work grows, where it jams, and how AdFlo keeps it moving</h2>

        <div role="tablist" aria-label="Steps" className="mt-3 inline-flex flex-wrap gap-1 rounded-2xl border border-white/15 bg-white/5 p-1 sm:rounded-full">
          {STEPS.map((s, i) => (
            <button
              key={s.id} id={`admin-flow-tab-${s.id}`} role="tab" type="button" aria-selected={index === i} aria-controls="admin-flow-panel" tabIndex={index === i ? 0 : -1}
              onClick={() => choose(i)} onKeyDown={(e) => onKey(e, i)}
              className={cn("rounded-full px-4 py-1.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#6f9bff]", index === i ? "bg-white text-[#0b1535]" : "text-white/75 hover:text-white")}
            >
              <span className="mr-1.5 opacity-60">{i + 1}</span>{s.tab}
            </button>
          ))}
        </div>

        <div id="admin-flow-panel" role="tabpanel" aria-labelledby={`admin-flow-tab-${step.id}`} aria-live="polite">
          <p className="mt-6 max-w-3xl text-2xl font-medium leading-snug tracking-tight sm:text-[1.7rem]">
            <span className="text-white">{step.lead} </span>
            <span className="text-[#7f9be0]">{step.rest}</span>
          </p>
          <div className="mt-8 rounded-2xl bg-[radial-gradient(rgba(255,255,255,0.09)_1px,transparent_1px)] [background-size:16px_16px] md:p-2">
            <Diagram step={step} />
            <Stacked step={step} />
          </div>
        </div>
      </div>
    </section>
  );
}
