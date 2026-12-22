import type { UpcomingDay, WorkloadRow } from "@/lib/dashboard/logic";

/** Rounds a chart's top value up to something readable (5, 10, 20, 50, 100 ...). */
function niceMax(n: number): number {
  if (n <= 5) return 5;
  const pow = 10 ** Math.floor(Math.log10(n));
  return ([1, 2, 5, 10].map((m) => m * pow).find((v) => v >= n)) ?? n;
}

/** Two bars per area: open work, and the part of it that needs attention. */
export function WorkloadChart({ rows }: { rows: WorkloadRow[] }) {
  const W = 640, H = 260, L = 12, R = 44, T = 16, B = 38;
  const top = niceMax(Math.max(0, ...rows.flatMap((r) => [r.open, r.attention])));
  const plotH = H - T - B, step = (W - L - R) / rows.length, barW = 16;
  const y = (v: number) => T + plotH - (v / top) * plotH;
  const empty = rows.every((r) => r.open === 0 && r.attention === 0);
  const summary = rows.map((r) => `${r.label}: ${r.open} open, ${r.attention} needing attention`).join("; ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Open work by area. ${summary}`} className="h-auto w-full">
      {[0, top / 2, top].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R + 8} y1={y(v)} y2={y(v)} className="stroke-border" strokeDasharray={v === 0 ? undefined : "2 4"} />
          {!empty && <text x={W - R + 16} y={y(v) + 4} className="fill-muted-foreground text-[0.875rem]">{Math.round(v)}</text>}
        </g>
      ))}
      {rows.map((r, i) => {
        const cx = L + step * i + step / 2;
        const bar = (v: number, x: number, cls: string) => v > 0 && (
          <rect x={x} y={y(v)} width={barW} height={y(0) - y(v)} rx={4} className={cls} />
        );
        return (
          <g key={r.label}>
            {bar(r.open, cx - barW - 2, "fill-muted-foreground/30")}
            {bar(r.attention, cx + 2, "fill-primary")}
            <text x={cx} y={H - 10} textAnchor="middle" className="fill-muted-foreground text-[0.9375rem]">{r.label}</text>
          </g>
        );
      })}
      {empty && <text x={(W - R) / 2} y={T + plotH / 2} textAnchor="middle" className="fill-muted-foreground text-[0.875rem]">Nothing open yet. Bars appear as you add invoices and tasks.</text>}
    </svg>
  );
}

/** A ring showing `percent` complete, with the figure in the middle. */
export function ProgressRing({ percent, label }: { percent: number; label: string }) {
  const r = 78, c = 2 * Math.PI * r, pct = Math.max(0, Math.min(100, percent));
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={`${label}: ${pct}%`} className="size-36 shrink-0">
      <circle cx="100" cy="100" r={r} fill="none" strokeWidth="12" className="stroke-border" />
      {pct > 0 && <circle cx="100" cy="100" r={r} fill="none" strokeWidth="12" strokeLinecap="butt" className="stroke-primary" strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 100 100)" />}
      <text x="100" y="112" textAnchor="middle" className="fill-foreground text-[2.75rem] font-semibold tabular-nums">{pct}%</text>
    </svg>
  );
}

/** A smooth line through the counts, with the busiest day marked. */
export function UpcomingChart({ days }: { days: UpcomingDay[] }) {
  const W = 520, H = 230, L = 14, R = 14, T = 40, B = 36;
  const top = niceMax(Math.max(0, ...days.map((d) => d.count)));
  const x = (i: number) => L + ((W - L - R) / (days.length - 1)) * i;
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const pts = days.map((d, i) => [x(i), y(d.count)] as const);
  // Catmull-Rom to cubic Bezier, so the line is smooth but never dips below the data.
  const line = pts.map((p, i) => {
    if (i === 0) return `M${p[0]},${p[1]}`;
    const p0 = pts[i - 2] ?? pts[i - 1], p1 = pts[i - 1], p2 = p, p3 = pts[i + 1] ?? p;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    return `C${c1[0]},${Math.min(c1[1], y(0))} ${c2[0]},${Math.min(c2[1], y(0))} ${p2[0]},${p2[1]}`;
  }).join(" ");
  const peak = days.reduce((best, d, i) => (d.count > days[best].count ? i : best), 0);
  const total = days.reduce((n, d) => n + d.count, 0);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Due in the next 7 days: ${days.map((d) => `${d.day} ${d.count}`).join(", ")}`} className="h-auto w-full">
      {[0, 0.5, 1].map((f) => <line key={f} x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} className="stroke-border" strokeDasharray={f === 0 ? undefined : "2 4"} />)}
      <path d={line} fill="none" strokeWidth="2" strokeLinecap="round" className="stroke-muted-foreground/70" />
      {total > 0 && (
        <g>
          <line x1={pts[peak][0]} x2={pts[peak][0]} y1={pts[peak][1]} y2={y(0)} className="stroke-border" />
          <circle cx={pts[peak][0]} cy={pts[peak][1]} r="5" strokeWidth="2" className="fill-card stroke-primary" />
          <text x={pts[peak][0]} y={pts[peak][1] - 14} textAnchor="middle" className="fill-primary font-mono text-[0.875rem] font-medium tabular-nums">{days[peak].count}</text>
        </g>
      )}
      {days.map((d, i) => <text key={d.day} x={x(i)} y={H - 10} textAnchor="middle" className="fill-muted-foreground text-[0.9375rem]">{d.label}</text>)}
      {total === 0 && <text x={W / 2} y={T + 28} textAnchor="middle" className="fill-muted-foreground text-[0.9375rem]">Nothing due in the next 7 days.</text>}
    </svg>
  );
}


/** A donut of slices, with the total in the middle. Slices with none are skipped. */
export function DonutChart({ slices, total, label }: { slices: { label: string; value: number; color: string }[]; total: number; label: string }) {
  const r = 78, c = 2 * Math.PI * r;
  const sum = slices.reduce((n, s) => n + s.value, 0);
  let offset = 0;
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={`${label}. ${slices.map((s) => `${s.label}: ${s.value}`).join(", ")}`} className="size-44 shrink-0">
      <circle cx="100" cy="100" r={r} fill="none" strokeWidth="30" className="stroke-border" />
      {sum > 0 && slices.filter((s) => s.value > 0).map((s) => {
        const len = (s.value / sum) * c;
        const el = <circle key={s.label} cx="100" cy="100" r={r} fill="none" strokeWidth="30" stroke={s.color} strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`} strokeDashoffset={-offset} transform="rotate(-90 100 100)" />;
        offset += len;
        return el;
      })}
      <text x="100" y="104" textAnchor="middle" className="fill-foreground text-[2.5rem] font-semibold tabular-nums">{total}</text>
      <text x="100" y="128" textAnchor="middle" className="fill-muted-foreground text-[0.875rem]">TOTAL</text>
    </svg>
  );
}

const dollars = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;

/** Income and expense side by side for each month. */
export function MoneyChart({ months }: { months: { label: string; incomeCents: number; expenseCents: number }[] }) {
  const W = 640, H = 240, L = 64, R = 8, T = 12, B = 34;
  const top = niceMax(Math.max(0, ...months.flatMap((m) => [m.incomeCents, m.expenseCents])) / 100);
  const plotH = H - T - B, step = (W - L - R) / months.length, barW = 22;
  const y = (dollarsValue: number) => T + plotH - (dollarsValue / top) * plotH;
  const summary = months.map((m) => `${m.label}: income ${dollars(m.incomeCents)}, expense ${dollars(m.expenseCents)}`).join("; ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Income and expense by month. ${summary}`} className="h-auto w-full">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} className="stroke-border" strokeDasharray={f === 0 ? undefined : "2 4"} />
          <text x={L - 8} y={y(top * f) + 4} textAnchor="end" className="fill-muted-foreground text-[0.8125rem]">{`$${(top * f).toLocaleString("en-US")}`}</text>
        </g>
      ))}
      {months.map((m, i) => {
        const cx = L + step * i + step / 2;
        return (
          <g key={m.label}>
            {m.incomeCents > 0 && <rect x={cx - barW - 2} y={y(m.incomeCents / 100)} width={barW} height={y(0) - y(m.incomeCents / 100)} rx={3} className="fill-sky-500" />}
            {m.expenseCents > 0 && <rect x={cx + 2} y={y(m.expenseCents / 100)} width={barW} height={y(0) - y(m.expenseCents / 100)} rx={3} className="fill-red-600" />}
            <text x={cx} y={H - 10} textAnchor="middle" className="fill-muted-foreground text-[0.875rem]">{m.label}</text>
          </g>
        );
      })}
    </svg>
  );
}
