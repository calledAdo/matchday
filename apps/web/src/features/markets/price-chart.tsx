"use client";
/** Market price chart: 0–100 scale with gridlines, stepped line (price holds between trades), area fill, live end dot. */
export function PriceChart({ data, color = "var(--brand)", label = "YES" }: { data: [number, number][]; color?: string; label?: string }) {
  const W = 640, H = 220, L = 36, R = 56, T = 12, B = 24;
  if (!data.length) return <div className="chart-empty">Loading price history…</div>;
  const pts = data.length === 1 ? [data[0], [Date.now(), data[0][1]] as [number, number]] : data;
  const t0 = pts[0][0], t1 = Math.max(pts[pts.length - 1][0], t0 + 1);
  const x = (t: number) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
  const y = (p: number) => T + (1 - p) * (H - T - B);
  let d = `M${x(pts[0][0]).toFixed(1)},${y(pts[0][1]).toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) d += ` H${x(pts[i][0]).toFixed(1)} V${y(pts[i][1]).toFixed(1)}`;
  const last = pts[pts.length - 1];
  const area = `${d} V${y(0)} H${x(t0)} Z`;
  const fmtDate = (t: number) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="price-chart" role="img" aria-label={`${label} price history, now ${(last[1] * 100).toFixed(1)}`}>
      <defs><linearGradient id="pc-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      {[0, 0.25, 0.5, 0.75, 1].map((g) => (
        <g key={g}><line x1={L} x2={W - R} y1={y(g)} y2={y(g)} className="pc-grid" /><text x={L - 8} y={y(g) + 4} textAnchor="end" className="pc-axis">{g * 100}</text></g>
      ))}
      <path d={area} fill="url(#pc-fill)" />
      <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx={x(last[0])} cy={y(last[1])} r="5" fill={color} className="pc-dot" />
      <text x={x(last[0]) + 10} y={y(last[1]) + 5} className="pc-now">{(last[1] * 100).toFixed(1)}</text>
      <text x={L} y={H - 4} className="pc-axis">{fmtDate(t0)} UTC</text>
      <text x={W - R} y={H - 4} textAnchor="end" className="pc-axis">Now</text>
    </svg>
  );
}
