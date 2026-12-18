import type { Reading } from '../types';

/** Tiny dependency-free sparkline of the last readings. */
export default function Spark({ points, color, muted }: { points: Reading[]; color: string; muted?: boolean }) {
  const W = 160, H = 44;
  if (points.length < 2) return <svg className="spark" viewBox={`0 0 ${W} ${H}`} aria-hidden><line x1="0" x2={W} y1={H - 4} y2={H - 4} stroke="rgba(255,255,255,.12)" strokeDasharray="3 4" /></svg>;
  const t0 = points[0].ts, t1 = points[points.length - 1].ts || t0 + 1;
  const max = Math.max(60, ...points.map((p) => p.co_ppm));
  const xy = points.map((p) => [((p.ts - t0) / Math.max(1, t1 - t0)) * W, H - 3 - (p.co_ppm / max) * (H - 8)] as const);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const id = 'sp' + color.replace('#', '') + (muted ? 'm' : '');
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden style={{ opacity: muted ? 0.35 : 1 }}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".4" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${line} L${W} ${H} L0 ${H} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
