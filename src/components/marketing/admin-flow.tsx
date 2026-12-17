"use client";

import { useEffect, useRef, useState } from "react";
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

const BRANCHES = ["Licenses", "Insurance", "Vendors", "Invoices", "Equipment", "Expenses", "Supplies", "Forms"];
const SYSTEMS = ["Accounting", "Payroll", "Construction"];

const STEPS: Step[] = [
  {
    id: "tree", tab: "The Work Tree",
    lead: "Admin grows like a tree.",
    rest: "Every part of the business, from licenses and insurance to vendors, invoices, equipment, expenses, supplies and forms, sends out its own branch of paperwork, deadlines and people to chase.",
    hub: { label: "Your Business", sub: "All Branches", tone: "blue" },
    line: "#5d70c7",
    leftLabel: "Separate", leftTone: "muted",
    connectors: ["Deadlines", "Documents"],
    bottomTitle: "Daily Routine", bottom: ["Remember", "Chase", "Find Files", "Retype", "Hope"], bottomTone: "muted",
    outTitle: "Needs", out: ["On Time", "Organized", "Moving"], outTone: "muted",
    summary: "Admin branches from licenses, insurance, vendors, invoices, equipment, expenses, supplies and forms into your business, each with its own deadlines and documents.",
  },
  {
    id: "bottleneck", tab: "The Bottleneck",
    lead: "Then it all lands on one desk.",
    rest: "Branches that should be simple become one person remembering, chasing and filing by hand. Accounting, payroll and field software are not built for it, so deadlines slip and work waits.",
    hub: { label: "You", sub: "Bottleneck", tone: "amber" },
    line: "#f59e0b",
    leftLabel: "No Admin", leftTone: "muted",
    connectors: ["Pile-Up", "Lost Files"],
    bottomTitle: "Daily Routine", bottom: ["Remember", "Chase", "Find Files", "Retype", "Hope"], bottomTone: "amber",
    outTitle: "Result", out: ["Late Renewals", "Lost Files", "Waiting"], outTone: "amber",
    summary: "All of the admin lands on one person, who remembers, chases and files by hand. The result is missed renewals, lost files and work waiting.",
  },
  {
    id: "flow", tab: "With AdFlo",
    lead: "AdFlo is the administrative layer.",
    rest: "It sits alongside accounting, payroll and construction management software, tracks every branch, and moves the paperwork through remind, collect, file, approve and report, so work flows without a bottleneck.",
    hub: { label: "AdFlo", sub: "Admin Layer", tone: "brand" },
    line: "#6f9bff",
    leftLabel: "Alongside", leftTone: "blue",
    connectors: ["Tracked", "Filed"],
    bottomTitle: "AdFlo Flow", bottom: ["Remind", "Collect", "File", "Approve", "Report"], bottomTone: "brand",
    outTitle: "Result", out: ["On Time", "One Place", "Less Chasing"], outTone: "green",
    summary: "AdFlo sits alongside accounting, payroll and construction software, tracks every branch, and moves paperwork through remind, collect, file, approve and report. Renewals arrive on time, records live in one place and there is less chasing.",
  },
];

const FILL: Record<Tone, string> = { muted: "#243468", blue: "#2f48bd", amber: "#b45309", green: "#0f766e", brand: "#4f3df5" };
const HUB_FILL: Record<Tone, string> = { muted: "#243468", blue: "#2a3f9c", amber: "#c2570a", green: "#0f766e", brand: "url(#adflo-hub)" };
const GROUP = "#070d26";
const GROUP_EDGE = "#1d2b66";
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
      <text x={x} y={y - 8} fill="#7f93d8" fontSize={10} fontWeight={700} letterSpacing="0.04em">{caption}</text>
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
    <svg viewBox="0 0 1000 480" role="img" aria-label={step.summary} className="hidden h-auto w-full xl:block" data-testid="admin-flow-diagram">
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

      <Group x={60} y={28} w={880} h={64} caption="Where It Comes From" />
      {BRANCHES.map((b, i) => <Chip key={b} x={76 + i * 108} y={42} w={100} h={36} label={b} tone="blue" />)}
      <Chip x={272} y={123} w={116} h={30} label={step.connectors[0]} tone="brand" size={11.5} />
      <Chip x={612} y={123} w={116} h={30} label={step.connectors[1]} tone="brand" size={11.5} />

      <Group x={20} y={210} w={180} h={132} caption="Other Systems" />
      {SYSTEMS.map((s, i) => <Chip key={s} x={36} y={222 + i * 40} w={148} h={32} label={s} tone="muted" size={12} />)}
      <Chip x={245} y={249} w={140} h={30} label={step.leftLabel} tone={step.leftTone === "muted" ? "muted" : "brand"} size={11.5} />

      <Group x={800} y={210} w={180} h={132} caption={step.outTitle} />
      {step.out.map((o, i) => <Chip key={o} x={816} y={222 + i * 40} w={148} h={32} label={o} tone={step.outTone} size={12} />)}
      <Chip x={635} y={249} w={100} h={30} label="Leads To" tone="muted" size={11.5} />

      {/* the hub: the middle of the story */}
      {hub.tone === "amber" && <rect x={420} y={216} width={160} height={96} rx={14} fill="#f59e0b" opacity={0.45} filter="url(#hub-glow)" />}
      {hub.tone === "brand" && <rect x={420} y={216} width={160} height={96} rx={14} fill="#4f3df5" opacity={0.5} filter="url(#hub-glow)" />}
      <rect x={420} y={216} width={160} height={96} rx={14} fill={HUB_FILL[hub.tone]} stroke="#ffffff22" style={T} />
      <text x={500} y={258} textAnchor="middle" fill="#fff" fontSize={hub.label.length > 6 ? 17 : 26} fontWeight={700}>{hub.label}</text>
      <text x={500} y={286} textAnchor="middle" fill="#ffffffcc" fontSize={13} fontWeight={500}>{hub.sub}</text>

      <Chip x={440} y={341} w={120} h={30} label="Workflow" tone="brand" size={11.5} />
      <Group x={150} y={396} w={700} h={64} caption={step.bottomTitle} />
      {step.bottom.map((b, i) => <Chip key={`${step.id}-${b}`} x={168 + i * 134} y={410} w={118} h={36} label={b} tone={step.bottomTone} />)}
    </svg>
  );
}

/** The same diagram, redrawn top to bottom at phone width so the labels stay readable. */
function Phone({ step }: { step: Step }) {
  const moving = step.id === "flow";
  const hub = step.hub;
  return (
    <svg viewBox="0 0 360 712" role="img" aria-label={step.summary} className="mx-auto h-auto w-full max-w-md xl:hidden" data-testid="admin-flow-stacked">
      <defs>
        <linearGradient id="adflo-hub-m" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#31a8ff" /><stop offset="0.55" stopColor="#4f3df5" /><stop offset="1" stopColor="#9654f4" />
        </linearGradient>
        <filter id="hub-glow-m" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="12" /></filter>
      </defs>

      <Group x={12} y={28} w={336} h={128} caption="Where It Comes From" />
      {BRANCHES.map((b, i) => <Chip key={b} x={24 + (i % 3) * 108} y={40 + Math.floor(i / 3) * 40} w={100} h={32} label={b} tone="blue" size={13} />)}
      {/* everything under the top group moves down together, to make room for its third row of chips */}
      <g transform="translate(0 40)">
      <Line d="M110 116 V180 H160 V198" color={step.line} moving={moving} />
      <Line d="M250 116 V180 H200 V198" color={step.line} moving={moving} />
      <Line d="M120 282 V310 H87 V372" color={step.line} moving={moving} />
      <Line d="M240 282 V310 H273 V372" color={step.line} moving={moving} />
      <Line d="M180 282 V566" color={step.line} moving={moving} />

      <Chip x={60} y={134} w={100} h={30} label={step.connectors[0]} tone="brand" size={12.5} />
      <Chip x={200} y={134} w={100} h={30} label={step.connectors[1]} tone="brand" size={12.5} />

      {hub.tone === "amber" && <rect x={100} y={198} width={160} height={84} rx={14} fill="#f59e0b" opacity={0.45} filter="url(#hub-glow-m)" />}
      {hub.tone === "brand" && <rect x={100} y={198} width={160} height={84} rx={14} fill="#4f3df5" opacity={0.5} filter="url(#hub-glow-m)" />}
      <rect x={100} y={198} width={160} height={84} rx={14} fill={hub.tone === "brand" ? "url(#adflo-hub-m)" : HUB_FILL[hub.tone]} stroke="#ffffff22" style={T} />
      <text x={180} y={234} textAnchor="middle" fill="#fff" fontSize={hub.label.length > 6 ? 19 : 28} fontWeight={700}>{hub.label}</text>
      <text x={180} y={262} textAnchor="middle" fill="#ffffffcc" fontSize={12.5} fontWeight={500}>{hub.sub}</text>

      <Chip x={37} y={296} w={100} h={30} label={step.leftLabel} tone={step.leftTone === "muted" ? "muted" : "brand"} size={12.5} />
      <Chip x={223} y={296} w={100} h={30} label="Leads To" tone="muted" size={12.5} />

      <Group x={12} y={372} w={150} h={120} caption="Other Systems" />
      {SYSTEMS.map((s, i) => <Chip key={s} x={24} y={384 + i * 36} w={126} h={30} label={s} tone="muted" size={13} />)}
      <Group x={198} y={372} w={150} h={120} caption={step.outTitle} />
      {step.out.map((o, i) => <Chip key={o} x={210} y={384 + i * 36} w={126} h={30} label={o} tone={step.outTone} size={13} />)}

      <Chip x={120} y={502} w={120} h={30} label="Workflow" tone="brand" size={12.5} />
      <Group x={12} y={566} w={336} h={88} caption={step.bottomTitle} />
      {step.bottom.map((b, i) => <Chip key={`${step.id}-${b}`} x={24 + (i % 3) * 108} y={578 + Math.floor(i / 3) * 40} w={100} h={32} label={b} tone={step.bottomTone} size={13} />)}
    
      </g>
    </svg>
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
            <Phone step={step} />
          </div>
        </div>
      </div>
    </section>
  );
}
