"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Big percentage that flashes lime/coral when the value moves. */
export function Pct({ value, className = "" }: { value: number | null; className?: string }) {
  const prev = useRef<number | null>(null);
  const [cls, setCls] = useState("");
  useEffect(() => {
    if (value !== null && prev.current !== null && Math.round(value * 100) !== Math.round(prev.current * 100)) {
      setCls(value > prev.current ? "flash-up" : "flash-down");
      const t = setTimeout(() => setCls(""), 650);
      prev.current = value;
      return () => clearTimeout(t);
    }
    prev.current = value;
  }, [value]);
  return (
    <span className={`num ${cls} ${className}`} aria-label={value === null ? "price loading" : `${Math.round(value * 100)} percent`}>
      {value === null ? "--" : Math.round(value * 100)}
      <span className="text-[0.55em] align-top ml-0.5 opacity-80">%</span>
    </span>
  );
}

export function ProbBar({ yes }: { yes: number | null }) {
  const p = yes === null ? 50 : Math.round(yes * 100);
  return (
    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-no/40" role="presentation">
      <div className="h-full bg-yes transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${p}%` }} />
    </div>
  );
}

export function Chip({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "accent" | "warn" | "no" }) {
  const t = { muted: "text-muted border-line", accent: "text-yes border-yes/40", warn: "text-warn border-warn/40", no: "text-no border-no/40" }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${t}`}>{children}</span>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />;
}

export function Sparkline({ data, color, height = 56 }: { data: [number, number][]; height?: number; color?:string }) {
  if (!data.length) {
    return <div className="flex items-center text-xs text-muted" style={{ height }}>Loading opening price…</div>;
  }
  if(data.length===1)data=[data[0],[data[0][0]+1,data[0][1]]];
  const w = 320;
  const xs = data.map((d) => d[0]);
  const x0 = xs[0];
  const span = Math.max(xs[xs.length - 1] - x0, 1);
  const lo = Math.min(...data.map((d) => d[1]), 0.4);
  const hi = Math.max(...data.map((d) => d[1]), 0.6);
  const pts = data.map(([t, p]) => `${(((t - x0) / span) * w).toFixed(1)},${(height - 4 - ((p - lo) / (hi - lo)) * (height - 8)).toFixed(1)}`);
  const up = data[data.length - 1][1] >= data[0][1];
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full" style={{ height }} role="img" aria-label="Price history">
      <polyline points={pts.join(" ")} fill="none" stroke={color??(up ? "var(--yes)" : "var(--no)")} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
