// Dependency-free SVG charts (line/area with hover tooltip, horizontal bars, columns).
import { useState } from 'react';

export const CHART = { main: '#244B35', mid: '#416B4D', soft: '#A9C7A8', tint: '#E8EFE7', grid: '#E2E6DF', text: '#6B756D', amber: '#B7791F' };

export function AreaChart({ data, unit, height = 220, ariaLabel }: { data: { label: string; value: number }[]; unit: string; height?: number; ariaLabel: string }) {
  const W = 860, H = height, pl = 40, pr = 12, pt = 14, pb = 28;
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = Math.ceil(max / 4 / 10) * 10 * 4 || 4;
  const x = (i: number) => pl + (data.length <= 1 ? 0 : (i * (W - pl - pr)) / (data.length - 1));
  const y = (v: number) => pt + (1 - v / nice) * (H - pt - pb);
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ');
  const area = `${line} L${x(data.length - 1)},${H - pb} L${x(0)},${H - pb} Z`;
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0, bd = 1e9;
    data.forEach((_, i) => { const dd = Math.abs(x(i) - px); if (dd < bd) { bd = dd; best = i; } });
    setHover(best);
  };
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={ariaLabel} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {[0, 1, 2, 3, 4].map((k) => {
          const v = (nice / 4) * k;
          return <g key={k}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} stroke={CHART.grid} strokeWidth="1" /><text x={pl - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill={CHART.text}>{Math.round(v)}</text></g>;
        })}
        {data.map((d, i) => (i % Math.ceil(data.length / 8) === 0 || i === data.length - 1) && (
          <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill={CHART.text}>{d.label}</text>
        ))}
        <path d={area} fill={CHART.tint} opacity="0.85" />
        <path d={line} fill="none" stroke={CHART.main} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {hover !== null && <>
          <line x1={x(hover)} x2={x(hover)} y1={pt} y2={H - pb} stroke={CHART.mid} strokeDasharray="3 3" />
          <circle cx={x(hover)} cy={y(data[hover].value)} r="5" fill={CHART.main} stroke="#fff" strokeWidth="2" />
        </>}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-1 rounded-md border border-line bg-white px-2.5 py-1.5 text-xs shadow-md"
          style={{ left: `${Math.min(78, Math.max(2, (x(hover) / W) * 100 - 8))}%` }}>
          <div className="text-mute">{data[hover].label}</div>
          <div className="font-semibold tabular-nums">{Math.round(data[hover].value * 10) / 10} {unit}</div>
        </div>
      )}
    </div>
  );
}

export function HBars({ data, unit }: { data: { label: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-3">
      {data.map((d) => (
        <li key={d.label} title={`${d.label}: ${d.value} ${unit}`}>
          <div className="mb-1 flex justify-between text-[13px]"><span className="text-ink">{d.label}</span><span className="tabular-nums text-mute">{Math.round(d.value * 10) / 10} {unit}</span></div>
          <div className="h-2.5 rounded-full bg-sage"><div className="h-2.5 rounded-full bg-forest transition-all" style={{ width: `${(d.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function Columns({ data, unit, height = 180 }: { data: { label: string; value: number }[]; unit: string; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex items-end gap-2" style={{ height }}>
      {data.map((d) => (
        <div key={d.label} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${d.label}: ${d.value} ${unit}`}>
          <span className="text-[11px] tabular-nums text-mute">{d.value}</span>
          <div className="w-full max-w-[34px] rounded-t-[4px] bg-moss" style={{ height: `${Math.max(3, (d.value / max) * (height - 44))}px` }} />
          <span className="text-[11px] text-mute">{d.label}</span>
        </div>
      ))}
    </div>
  );
}
