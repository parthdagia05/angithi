import type { Config, Status } from '../types';
import { STATUS_COLOR } from '../status';

const MAX = 300;
const R = 100;
const CX = 120;
const CY = 118;

const pt = (v: number, r = R) => {
  const a = Math.PI * (1 - Math.min(Math.max(v, 0), MAX) / MAX);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)] as const;
};
const arc = (from: number, to: number, r = R) => {
  const [x1, y1] = pt(from, r);
  const [x2, y2] = pt(to, r);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

/** Semicircle CO gauge: coloured zones come from the config thresholds, never literals. */
export default function Gauge({ ppm, status, thresholds, unit }: {
  ppm: number | null; status: Status; thresholds: Config['thresholds']; unit: string;
}) {
  const { warn, danger, critical } = thresholds;
  const color = STATUS_COLOR[status];
  const v = ppm ?? 0;
  const zones: [number, number, Status][] = [[0, warn, 'safe'], [warn, danger, 'warn'], [danger, critical, 'danger'], [critical, MAX, 'critical']];
  const [mx, my] = pt(v);
  return (
    <svg className="gauge" viewBox="0 0 240 150" role="img" aria-label={ppm == null ? 'No reading' : `${Math.round(ppm)} ${unit}`}>
      {zones.map(([a, b, s]) => (
        <path key={s} d={arc(a, b)} stroke={STATUS_COLOR[s]} strokeOpacity={0.32} strokeWidth={14} fill="none" strokeLinecap="butt" />
      ))}
      {ppm != null && v > 0 && <path d={arc(0, v)} stroke={color} strokeWidth={14} fill="none" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 8px ${color}88)` }} />}
      {ppm != null && <circle cx={mx} cy={my} r={9} fill="#0b0f16" stroke={color} strokeWidth={4} />}
      {[warn, danger, critical].map((t) => {
        const [x, y] = pt(t, R + 17);
        return <text key={t} x={x} y={y + 3} textAnchor="middle" className="gauge-tick">{t}</text>;
      })}
      <text x={CX} y={CY - 14} textAnchor="middle" className="gauge-num" fill={ppm == null ? '#7f8a99' : '#f4efe6'}>{ppm == null ? '—' : Math.round(ppm)}</text>
      <text x={CX} y={CY + 8} textAnchor="middle" className="gauge-unit">{unit}</text>
    </svg>
  );
}
