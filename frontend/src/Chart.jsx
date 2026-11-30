const W = 600, H = 250, L = 38, R = 8, T = 10, B = 34;
export default function Chart({ slots, k, limit, ymax, scrub }) {
  const n = slots.length, x = i => L + (i / (n - 1)) * (W - L - R), y = v => T + (1 - v / ymax) * (H - T - B);
  const area = f => slots.map((s, i) => `${i ? "L" : "M"}${x(i)},${y(f(s))}`).join("") + `L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`;
  const id = "c" + k, bw = (W - L - R) / (n - 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`${k} load curve`}>
      <defs><clipPath id={id}><rect x="0" y="0" width={W} height={y(limit)} /></clipPath></defs>
      {[0, 100, 200, 300, 400].filter(v => v <= ymax).map(v => (
        <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 6} y={y(v) + 3} className="ax" textAnchor="end">{v}</text></g>))}
      {slots.map((s, i) => <rect key={i} x={x(i) - bw / 2} y={H - B + 6} width={bw + .5} height="7" className={"band " + s.band} />)}
      {slots.map((s, i) => i % 8 === 0 && <text key={i} x={x(i)} y={H - 6} className="ax" textAnchor="middle">{s.t}</text>)}
      <path d={area(s => s[k])} className={k === "unc" ? "ev bad" : "ev good"} />
      <path d={area(s => s.base)} className="basefill" />
      {k === "unc" && <path d={area(s => s.unc)} className="over" clipPath={`url(#${id})`} />}
      <line x1={L} x2={W - R} y1={y(limit)} y2={y(limit)} className="limit" />
      <text x={W - R} y={y(limit) - 5} className="limtxt" textAnchor="end">transformer limit {limit} kVA</text>
      {scrub != null && <line x1={x(scrub)} x2={x(scrub)} y1={T} y2={H - B} className="scrub" />}
    </svg>);
}
