import { memo, type ReactNode } from 'react';
import { PLAN, VB, iso, roomCenter, roomOrigin, type Slot } from '../houseLayout';
import type { Room, Status } from '../types';
import { STATUS_COLOR, StatusBadge, displayStatus } from '../status';
import { useLang } from '../i18n';

type Pt = [number, number];
const pts = (p: Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

/* ───────────── static scene (drawn once; never re-rendered by polling) ───────────── */

interface P { x: number; y: number; z?: number; w: number; d: number; h: number; c: string; top?: string; cl?: string; cr?: string }
/** An axis-aligned block with three lit faces: top, right (+x) and left (+y). */
const Part = ({ x, y, z = 0, w, d, h, c, top, cl, cr }: P) => (
  <g>
    <polygon points={pts([iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)])} fill={cr ?? shade(c, 0.6)} />
    <polygon points={pts([iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)])} fill={cl ?? shade(c, 0.82)} />
    <polygon points={pts([iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)])} fill={top ?? shade(c, 1.12)} />
  </g>
);

interface Item { k: number; r: string; node: ReactNode }
const roomOf = (x: number, y: number) => `${x >= 4 ? 1 : 0}-${y >= 4 ? 1 : 0}`; // 'col-row'
/** One piece of furniture. `at` = its footprint [x,y,w,d]; it is depth-sorted as a unit, its parts draw in order. */
const furn = (id: string, at: [number, number, number, number], parts: P[]): Item => ({
  k: at[0] + at[2] + at[1] + at[3],
  r: roomOf(at[0] + at[2] / 2, at[1] + at[3] / 2),
  node: <g key={id}>{parts.map((p, i) => <Part key={i} {...p} />)}</g>,
});

const flat = (x0: number, y0: number, x1: number, y1: number, z: number, fill: string, op = 1) => (
  <polygon points={pts([iso(x0, y0, z), iso(x1, y0, z), iso(x1, y1, z), iso(x0, y1, z)])} fill={fill} opacity={op} />
);

/** A glowing window on a wall that runs along x (plane y = p; p = 0 is the outer back wall). */
const winY = (x0: number, x1: number, z0: number, z1: number, p = 0) => {
  const q = [iso(x0, p, z0), iso(x1, p, z0), iso(x1, p, z1), iso(x0, p, z1)] as Pt[];
  const m = iso((x0 + x1) / 2, p, z0), m2 = iso((x0 + x1) / 2, p, z1), h1 = iso(x0, p, (z0 + z1) / 2), h2 = iso(x1, p, (z0 + z1) / 2);
  return (
    <g key={`wy${x0}${p}`}>
      <polygon points={pts(q)} fill="url(#win)" stroke="#3b2a1d" strokeWidth={3} />
      <path d={`M${m} L${m2} M${h1} L${h2}`} stroke="#3b2a1d" strokeWidth={2.4} />
    </g>
  );
};
/** …and on a wall that runs along y (plane x = p). */
const winX = (y0: number, y1: number, z0: number, z1: number, p = 0) => {
  const q = [iso(p, y0, z0), iso(p, y1, z0), iso(p, y1, z1), iso(p, y0, z1)] as Pt[];
  const m = iso(p, (y0 + y1) / 2, z0), m2 = iso(p, (y0 + y1) / 2, z1), h1 = iso(p, y0, (z0 + z1) / 2), h2 = iso(p, y1, (z0 + z1) / 2);
  return (
    <g key={`wx${y0}${p}`}>
      <polygon points={pts(q)} fill="url(#win)" stroke="#3b2a1d" strokeWidth={3} />
      <path d={`M${m} L${m2} M${h1} L${h2}`} stroke="#3b2a1d" strokeWidth={2.4} />
    </g>
  );
};
const frameY = (x0: number, x1: number, z0: number, z1: number, c: string, p = 0) => (
  <polygon key={`fy${x0}${p}`} points={pts([iso(x0, p, z0), iso(x1, p, z0), iso(x1, p, z1), iso(x0, p, z1)])} fill={c} stroke="#2a1f17" strokeWidth={2.5} />
);
const frameX = (y0: number, y1: number, z0: number, z1: number, c: string, p = 0) => (
  <polygon key={`fx${y0}${p}`} points={pts([iso(p, y0, z0), iso(p, y1, z0), iso(p, y1, z1), iso(p, y0, z1)])} fill={c} stroke="#2a1f17" strokeWidth={2.5} />
);

const range = (a: number, b: number) => { const o: [number, number][] = []; for (let s = a; s < b - 1e-6; s += 1) o.push([s, Math.min(1, b - s)]); return o; };

function buildItems(): Item[] {
  const it: Item[] = [];
  // ── bedroom
  it.push(furn('bed', [1, 0.15, 2, 2.3], [
    { x: 0.95, y: 0.15, w: 2.1, d: 0.14, h: 1.05, c: '#5b3f2c' },
    { x: 1, y: 0.2, w: 2, d: 2.25, h: 0.4, c: '#4a3326' },
    { x: 1.05, y: 0.25, z: 0.4, w: 1.9, d: 2.15, h: 0.22, c: '#e2d8c9' },
    { x: 1.05, y: 1.15, z: 0.4, w: 1.9, d: 1.25, h: 0.27, c: '#a24d46' },
    { x: 1.2, y: 0.32, z: 0.62, w: 0.7, d: 0.45, h: 0.16, c: '#f2eadf' },
    { x: 2.1, y: 0.32, z: 0.62, w: 0.7, d: 0.45, h: 0.16, c: '#f2eadf' },
  ]));
  it.push(furn('ns1', [0.3, 0.3, 0.55, 0.55], [{ x: 0.3, y: 0.3, w: 0.55, d: 0.55, h: 0.5, c: '#6b4a30' }, { x: 0.45, y: 0.45, z: 0.5, w: 0.25, d: 0.25, h: 0.34, c: '#ffd58a', cl: '#ffcf80', cr: '#e9b868', top: '#fff0c8' }]));
  it.push(furn('ns2', [3.15, 0.3, 0.55, 0.55], [{ x: 3.15, y: 0.3, w: 0.55, d: 0.55, h: 0.5, c: '#6b4a30' }, { x: 3.3, y: 0.45, z: 0.5, w: 0.25, d: 0.25, h: 0.34, c: '#ffd58a', cl: '#ffcf80', cr: '#e9b868', top: '#fff0c8' }]));
  it.push(furn('ward', [0.2, 2.7, 0.75, 1.2], [{ x: 0.2, y: 2.7, w: 0.75, d: 1.2, h: 1.9, c: '#5a4033' }, { x: 0.93, y: 3.25, z: 0.9, w: 0.04, d: 0.08, h: 0.3, c: '#d8c8a4' }]));
  // ── kitchen
  it.push(furn('counter', [4.2, 0.2, 2.9, 0.75], [
    { x: 4.2, y: 0.2, w: 2.9, d: 0.75, h: 0.9, c: '#7a5638', top: '#e5dfd3' },
    { x: 5.1, y: 0.35, z: 0.9, w: 0.36, d: 0.36, h: 0.05, c: '#15171a', top: '#0f1114' },
    { x: 5.75, y: 0.35, z: 0.9, w: 0.36, d: 0.36, h: 0.05, c: '#15171a', top: '#0f1114' },
  ]));
  it.push(furn('uppers', [4.3, 0.2, 2.6, 0.45], [{ x: 4.3, y: 0.2, z: 1.6, w: 2.6, d: 0.45, h: 0.8, c: '#6b4a30' }, { x: 5.0, y: 0.2, z: 1.3, w: 0.95, d: 0.55, h: 0.28, c: '#a3a9b0' }]));
  it.push(furn('fridge', [7.1, 0.2, 0.75, 0.8], [{ x: 7.1, y: 0.2, w: 0.75, d: 0.8, h: 2.05, c: '#aab0b8' }]));
  it.push(furn('island', [5, 2.3, 2.2, 0.8], [
    { x: 5, y: 2.3, w: 2.2, d: 0.8, h: 0.9, c: '#7a5638', top: '#e5dfd3' },
    { x: 5.9, y: 2.55, z: 0.9, w: 0.32, d: 0.32, h: 0.16, c: '#c4683a' },
  ]));
  [5.2, 5.95, 6.7].forEach((x, i) => it.push(furn('stool' + i, [x, 3.35, 0.36, 0.36], [{ x, y: 3.35, w: 0.36, d: 0.36, h: 0.62, c: '#2b2623', top: '#eadfd0' }])));
  // ── living room
  it.push(furn('sofa', [0.2, 4.9, 1.05, 2.4], [
    { x: 0.2, y: 4.9, w: 1.05, d: 2.4, h: 0.42, c: '#a85d3f' },
    { x: 0.2, y: 4.9, w: 0.3, d: 2.4, h: 0.98, c: '#8f4b32' },
    { x: 0.2, y: 4.9, w: 1.05, d: 0.28, h: 0.68, c: '#8f4b32' },
    { x: 0.2, y: 7.02, w: 1.05, d: 0.28, h: 0.68, c: '#8f4b32' },
    { x: 0.55, y: 5.3, z: 0.42, w: 0.65, d: 0.85, h: 0.12, c: '#b86c4c' },
    { x: 0.55, y: 6.2, z: 0.42, w: 0.65, d: 0.8, h: 0.12, c: '#b86c4c' },
  ]));
  it.push(furn('shelfL', [0.2, 4.15, 0.4, 0.7], [{ x: 0.2, y: 4.15, w: 0.4, d: 0.7, h: 1.75, c: '#5b3f2c' }, { x: 0.45, y: 4.2, z: 1.1, w: 0.06, d: 0.6, h: 0.3, c: '#c46b4e' }, { x: 0.45, y: 4.2, z: 0.5, w: 0.06, d: 0.6, h: 0.3, c: '#7d94a8' }]));
  it.push(furn('coffee', [1.85, 5.5, 0.85, 1.15], [{ x: 1.85, y: 5.5, w: 0.85, d: 1.15, h: 0.36, c: '#6b4a30', top: '#a27a50' }]));
  it.push(furn('armchair', [2.5, 7.0, 0.85, 0.8], [{ x: 2.5, y: 7.0, w: 0.85, d: 0.8, h: 0.42, c: '#6f7f68' }, { x: 2.5, y: 7.0, w: 0.85, d: 0.2, h: 0.85, c: '#5f6e59' }]));
  it.push(furn('plantL', [3.2, 4.4, 0.45, 0.45], [{ x: 3.2, y: 4.4, w: 0.45, d: 0.45, h: 0.4, c: '#7a4a35' }, { x: 3.1, y: 4.3, z: 0.4, w: 0.65, d: 0.65, h: 0.75, c: '#3f7a48' }]));
  // ── study
  it.push(furn('desk', [6.2, 4.4, 1.6, 0.8], [
    { x: 6.2, y: 4.4, w: 1.6, d: 0.8, h: 0.76, c: '#6b4a30', top: '#936a42' },
    { x: 6.8, y: 4.55, z: 0.76, w: 0.45, d: 0.32, h: 0.04, c: '#3a3f45' },
    { x: 6.9, y: 4.5, z: 0.8, w: 0.25, d: 0.04, h: 0.3, c: '#a9b4c0', cl: '#c9d6e4', cr: '#8f9aa8' },
  ]));
  it.push(furn('chair', [6.7, 5.5, 0.55, 0.55], [{ x: 6.7, y: 5.5, w: 0.55, d: 0.55, h: 0.48, c: '#2b2623' }, { x: 6.7, y: 6.0, w: 0.55, d: 0.1, h: 0.95, c: '#2b2623' }]));
  it.push(furn('shelfS', [4.3, 5.0, 0.4, 1.8], [{ x: 4.3, y: 5, w: 0.4, d: 1.8, h: 1.7, c: '#5b3f2c' }, { x: 4.62, y: 5.1, z: 1.1, w: 0.05, d: 0.5, h: 0.3, c: '#d1a55a' }, { x: 4.62, y: 5.9, z: 1.1, w: 0.05, d: 0.7, h: 0.3, c: '#7d94a8' }, { x: 4.62, y: 5.2, z: 0.5, w: 0.05, d: 0.9, h: 0.3, c: '#c46b4e' }]));
  it.push(furn('armS', [4.9, 7.0, 0.9, 0.85], [{ x: 4.9, y: 7.0, w: 0.9, d: 0.85, h: 0.45, c: '#876a4c' }, { x: 4.9, y: 7.0, w: 0.9, d: 0.2, h: 0.85, c: '#765b40' }]));
  it.push(furn('plantS', [7.2, 7.2, 0.45, 0.45], [{ x: 7.2, y: 7.2, w: 0.45, d: 0.45, h: 0.4, c: '#7a4a35' }, { x: 7.1, y: 7.1, z: 0.4, w: 0.65, d: 0.65, h: 0.8, c: '#3f7a48' }]));
  // ── interior partitions (low, with doorways) and the low front wall, cut into <=1-unit pieces so they depth-sort correctly
  const part = (x: number, y: number, w: number, d: number) => it.push({ k: x + w + y + d, r: 'wall', node: <Part key={`p${x}-${y}`} x={x} y={y} w={w} d={d} h={0.55} c="#cdbb98" top="#e9dcbc" /> });
  const SOLID: [number, number][] = [[0, 1.5], [2.5, 5.5], [6.5, 8]]; // wall runs between the doorways
  SOLID.forEach(([a, b]) => range(a, b).forEach(([s, l]) => { part(3.93, s, 0.14, l); part(s, 3.93, l, 0.14); }));
  const front = (x: number, y: number, w: number, d: number) => it.push({ k: x + w + y + d, r: 'wall', node: <Part key={`f${x}-${y}`} x={x} y={y} w={w} d={d} h={0.5} c="#3a332d" top="#5a4e44" /> });
  [[0, 3.2], [4.8, 8.2]].forEach(([a, b]) => range(a, b).forEach(([s, l]) => front(s, 8, l, 0.2)));
  range(0, 8).forEach(([s, l]) => front(8, s, 0.2, l));
  return it.sort((a, b) => a.k - b.k);
}

const ITEMS = buildItems();

function Tree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const [cx, cy] = iso(x, y, 0);
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s})`}>
      <ellipse cx={8} cy={4} rx={44} ry={15} fill="rgba(0,0,0,.35)" />
      <rect x={-5} y={-44} width={10} height={48} rx={4} fill="#4a3426" />
      <circle cx={-20} cy={-66} r={30} fill="url(#leaf)" />
      <circle cx={22} cy={-62} r={28} fill="url(#leaf)" />
      <circle cx={0} cy={-92} r={34} fill="url(#leaf)" />
    </g>
  );
}

const FLOOR: Record<string, string> = { '0-0': '#8f6338', '1-0': '#7a756d', '0-1': '#86592f', '1-1': '#9a7448' };
const RUGS: { r: string; b: [number, number, number, number]; c: string; op?: number }[] = [
  { r: '0-0', b: [0.9, 0.6, 3.5, 3.4], c: '#6d3f3f' }, { r: '0-1', b: [0.9, 4.6, 3.3, 7.5], c: '#5a4560' }, { r: '1-1', b: [5.0, 4.5, 7.4, 7.0], c: '#45566a', op: 0.8 },
];
const WALL = 2.6;
const ALL_ROOMS = ['0-0', '1-0', '0-1', '1-1'];

/** Subtle floor lines: tile joints in the kitchen, planks elsewhere. */
const floorLines = (r: string) => {
  const [c, rw] = r.split('-').map(Number);
  const x0 = c * 4, y0 = rw * 4;
  return r === '1-0' ? (
    <g key={'fl' + r} stroke="rgba(0,0,0,.22)" strokeWidth={1}>
      {range(4, 8).map(([s]) => <path key={'kx' + s} d={`M${iso(s, 0, 0.03)} L${iso(s, 4, 0.03)}`} />)}
      {range(0, 4).map(([s]) => <path key={'ky' + s} d={`M${iso(4, s, 0.03)} L${iso(8, s, 0.03)}`} />)}
    </g>
  ) : (
    <g key={'fl' + r} stroke="rgba(0,0,0,.14)" strokeWidth={1}>
      {[0.5, 1.5, 2.5, 3.5].map((d) => <path key={d} d={`M${iso(x0, y0 + d, 0.03)} L${iso(x0 + 4, y0 + d, 0.03)}`} />)}
    </g>
  );
};

const chimney = (
  <g key="chimney">
    <Part x={6.9} y={-0.05} z={WALL} w={0.55} d={0.55} h={0.85} c="#8a4b3a" top="#6f3b2d" />
    <Part x={6.84} y={-0.11} z={WALL + 0.85} w={0.67} d={0.67} h={0.1} c="#2e2a28" />
  </g>
);

/** Windows and pictures on each room's own two back walls (used by the close-up view). */
const DECOR: Record<string, ReactNode[]> = {
  '0-0': [winY(1.15, 2.85, 1.35, 2.3), winX(0.9, 2.4, 1.1, 2.1), winY(3.4, 3.85, 1.3, 2.3)],
  '1-0': [frameY(4.5, 5.1, 1.9, 2.4, '#6a8b9a'), frameY(7.0, 7.5, 2.15, 2.5, '#c8a05a'), winX(1.0, 2.6, 1.1, 2.1, 4), chimney],
  '0-1': [winX(5.2, 7.0, 1.15, 2.15), winY(1.0, 2.8, 1.2, 2.2, 4)],
  '1-1': [winY(6.2, 7.7, 1.2, 2.2, 4), frameX(5.2, 6.2, 1.7, 2.4, '#c8a05a', 4)],
};

/**
 * The house scene. With `only` ('col-row') it draws just that room as a stand-alone cutaway box,
 * used by the room close-up; otherwise the whole house on its lawn.
 */
export const Scene = memo(function Scene({ only }: { only?: string }) {
  const rooms = only ? [only] : ALL_ROOMS;
  const items = only ? ITEMS.filter((i) => i.r === only) : ITEMS;
  const [oc, orow] = (only ?? '0-0').split('-').map(Number);
  const x0 = oc * 4, y0 = orow * 4;
  return (
    <g>
      <defs>
        <linearGradient id="win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe3a8" /><stop offset="1" stopColor="#f4a94f" /></linearGradient>
        <radialGradient id="leaf" cx=".4" cy=".35" r=".8"><stop offset="0" stopColor="#5f9a55" /><stop offset="1" stopColor="#25472f" /></radialGradient>
        <radialGradient id="ground" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="rgba(0,0,0,.6)" /><stop offset="1" stopColor="rgba(0,0,0,0)" /></radialGradient>
      </defs>
      {!only && (
        <>
          <ellipse cx={700} cy={742} rx={600} ry={80} fill="url(#ground)" />
          {/* plinth + lawn */}
          <Part x={-1.2} y={-1.2} z={-0.38} w={10.4} d={10.4} h={0.38} c="#2f2a26" top="#2a4631" />
          {[[3.3, 8.35], [3.3, 8.95]].map(([x, y]) => <g key={y}>{flat(x, y, x + 1.4, y + 0.45, 0.02, '#7a6f62')}</g>)}
          <Tree x={9.0} y={-0.4} s={0.9} />
          <Tree x={-0.6} y={5.8} s={0.95} />
        </>
      )}
      {only && <Part x={x0 - 0.28} y={y0 - 0.28} z={-0.3} w={4.28} d={4.28} h={0.3} c="#2f2a26" top="#2f2a26" />}
      {rooms.map((r) => <g key={r}>{(() => { const [c, rw] = r.split('-').map(Number); return flat(c * 4, rw * 4, c * 4 + 4, rw * 4 + 4, 0.02, FLOOR[r]); })()}{floorLines(r)}</g>)}
      {RUGS.filter((g) => rooms.includes(g.r)).map((g) => <g key={g.r}>{flat(g.b[0], g.b[1], g.b[2], g.b[3], 0.04, g.c, g.op)}</g>)}
      {/* back walls (inside faces catch the warm light) */}
      {only ? (
        <>
          <Part x={x0 - 0.28} y={y0 - 0.28} w={4.28} d={0.28} h={WALL} c="#c9b89a" cl="#b39f80" top="#3a3d45" />
          <Part x={x0 - 0.28} y={y0} w={0.28} d={4} h={WALL} c="#c9b89a" cr="#8f7d63" top="#3a3d45" />
          {DECOR[only]}
        </>
      ) : (
        <>
          <Part x={-0.28} y={-0.28} w={PLAN + 0.28} d={0.28} h={WALL} c="#c9b89a" cl="#b39f80" top="#3a3d45" />
          <Part x={-0.28} y={0} w={0.28} d={PLAN} h={WALL} c="#c9b89a" cr="#8f7d63" top="#3a3d45" />
          {/* red-tile trim along the top of the back walls */}
          <Part x={-0.34} y={-0.34} z={WALL} w={PLAN + 0.34} d={0.12} h={0.1} c="#9a3d2e" />
          <Part x={-0.34} y={-0.22} z={WALL} w={0.12} d={PLAN + 0.22} h={0.1} c="#9a3d2e" />
          {winY(1.15, 2.85, 1.35, 2.3)}
          {winX(0.9, 2.4, 1.1, 2.1)}
          {winX(5.2, 7.0, 1.15, 2.15)}
          {winY(3.4, 3.85, 1.3, 2.3)}
          {frameY(4.5, 5.1, 1.9, 2.4, '#6a8b9a')}
          {frameY(7.0, 7.5, 2.15, 2.5, '#c8a05a')}
          {chimney}
        </>
      )}
      {/* furniture (+ partitions in the full house), back to front */}
      {items.map((i, n) => <g key={n}>{i.node}</g>)}
      {!only && (
        <>
          <Tree x={1.0} y={9.1} s={1.1} />
          <Tree x={9.0} y={8.6} s={1} />
        </>
      )}
    </g>
  );
});

/* ───────────── live overlays: one group per room ───────────── */

export const GLOW: Record<Status, string> = { safe: '#ffb866', warn: '#ffc24d', danger: '#ff6a3d', critical: '#ff3d55', offline: '#000000' };
export const TINT: Record<Status, number> = { safe: 0, warn: 0.2, danger: 0.34, critical: 0.46, offline: 0 };

export interface ResolvedSlot { slot: Slot; room?: Room }

function RoomLayer({ rs, onOpen }: { rs: ResolvedSlot; onOpen: (r: Room) => void }) {
  const { t } = useLang();
  const { slot, room } = rs;
  const status: Status | null = room ? displayStatus(room) : null;
  const o = roomOrigin(slot);
  const [x0, y0, x1, y1] = [o.x, o.y, o.x + PLAN / 2, o.y + PLAN / 2];
  const diamond = pts([iso(x0, y1, 0.05), iso(x1, y1, 0.05), iso(x1, y0, 0.05), iso(x0, y0, 0.05)]);
  const hull = pts([iso(x0, y1, 0), iso(x1, y1, 0), iso(x1, y0, 0), iso(x1, y0, 1.7), iso(x0, y0, 1.7), iso(x0, y1, 1.7)]);
  const [cx, cy] = roomCenter(slot);
  const alarm = status === 'danger' || status === 'critical';
  const color = status ? STATUS_COLOR[status] : '#8a8f98';
  const lit = status != null && status !== 'offline';
  const gid = `gl-${slot.kind}`;
  const label = room ? `${room.name}, ${t(status === 'offline' ? 'offline' : (status as Status))}${room.co_ppm != null ? `, ${Math.round(room.co_ppm)} ppm` : ''}` : `${slot.label}, ${t('noSensor')}`;
  const ppm = room && room.co_ppm != null && status !== 'offline' ? Math.round(room.co_ppm) : null;
  const act = () => room && onOpen(room);
  return (
    <g className={'rl' + (alarm ? ' alarm' : '') + (room ? ' has' : '')}>
      <defs>
        <radialGradient id={gid} cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor={GLOW[status ?? 'safe']} stopOpacity={alarm ? 0.55 : 0.4} />
          <stop offset="1" stopColor={GLOW[status ?? 'safe']} stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* rooms without a live sensor feed sit in the dark */}
      {!lit && <polygon points={hull} fill="rgba(6,5,4,.42)" pointerEvents="none" />}
      {lit && <circle cx={cx} cy={cy - 30} r={alarm ? 250 : 210} fill={`url(#${gid})`} className="glow" pointerEvents="none" />}
      {status && TINT[status] > 0 && <polygon points={diamond} fill={color} opacity={TINT[status]} className="tint" pointerEvents="none" />}
      <polygon points={diamond} fill="none" stroke={lit ? color : '#8a8f98'} strokeWidth={3} className="outline" pointerEvents="none" />
      {/* leader line to the info label (desktop) */}
      <path d={`M${cx},${cy} L${slot.labelAt.x},${slot.labelAt.y}`} className="leader" stroke="rgba(255,235,205,.38)" strokeWidth={1.6} strokeDasharray="2 6" strokeLinecap="round" fill="none" pointerEvents="none" />
      {/* room marker: marks the ROOM, not a sensor position (none is configured) */}
      <g transform={`translate(${cx} ${cy})`} pointerEvents="none">
        {alarm && <circle r={16} fill="none" stroke={color} strokeWidth={3} className="ping" />}
        <circle r={14} fill="rgba(12,9,7,.78)" stroke={color} strokeWidth={3.5} strokeDasharray={room ? undefined : '4 4'} />
        <circle r={5} fill={color} opacity={room ? 1 : 0.35} />
        {/* compact value pill: shown on phones, where the side labels are hidden */}
        <g className="mk-pill" transform="translate(0 38)">
          <rect x={-58} y={-20} width={116} height={40} rx={20} fill="rgba(12,9,7,.86)" stroke={color} strokeWidth={2.5} />
          <text textAnchor="middle" y={9} fontSize={26} fontWeight={700} fill="#f6efe4">{room ? (ppm ?? '—') : '—'}</text>
        </g>
      </g>
      {slot.sensor && (
        <g transform={`translate(${iso(slot.sensor.x, slot.sensor.y, 0.9).join(' ')})`} pointerEvents="none">
          <rect x={-9} y={-9} width={18} height={18} rx={4} fill="#0c0907" stroke={color} strokeWidth={3} />
        </g>
      )}
      {/* click / keyboard target covering the whole room volume */}
      {room && (
        <polygon points={hull} fill="transparent" className="hit" role="link" tabIndex={0} aria-label={label}
          onClick={act} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), act())} />
      )}
    </g>
  );
}

/** Info label that hangs off a room, outside the house. Hidden on phones (see .room-chips). */
function RoomLabel({ rs, onOpen }: { rs: ResolvedSlot; onOpen: (r: Room) => void }) {
  const { t } = useLang();
  const { slot, room } = rs;
  const status: Status | null = room ? displayStatus(room) : null;
  const style = { left: `${(slot.labelAt.x / VB.w) * 100}%`, top: `${(slot.labelAt.y / VB.h) * 100}%`, ['--c' as string]: status ? STATUS_COLOR[status] : '#8a8f98' };
  const body = (
    <>
      <span className="hl-name">{room?.name ?? slot.label}</span>
      {room ? (
        <>
          <span className={'hl-ppm' + (status === 'offline' ? ' stale' : '')}>
            {room.co_ppm == null || status === 'offline' ? '—' : Math.round(room.co_ppm)}<small>{t('ppm')}</small>
          </span>
          <StatusBadge status={status as Status} />
          <span className="hl-meta">
            <span className={'src ' + (room.source === 'simulator' ? 'sim' : 'real')}>{room.source === 'simulator' ? t('simulated') : t('sensorChip')}</span>
            {room.temp_c != null && <span>{room.temp_c}°C</span>}
            {room.humidity != null && <span>{room.humidity}%</span>}
          </span>
        </>
      ) : <span className="hl-none">{t('noSensor')}</span>}
    </>
  );
  return room
    ? <button className={`hl hl-${slot.labelAt.align} s-${status}`} style={style} onClick={() => onOpen(room)}>{body}</button>
    : <div className={`hl hl-${slot.labelAt.align} s-none`} style={style}>{body}</div>;
}

/** The house itself: an original isometric cutaway drawn in SVG. Rooms are clickable; status drives light, tint and glow. */
export default function House({ slots, onOpen, alarm }: { slots: ResolvedSlot[]; onOpen: (r: Room) => void; alarm: boolean }) {
  return (
    <div className={'house-frame' + (alarm ? ' alarm' : '')} style={{ ['--ar' as string]: VB.w / VB.h }}>
      <svg viewBox={`0 0 ${VB.w} ${VB.h}`} role="group" aria-label="House">
        <Scene />
        {slots.map((rs) => <RoomLayer key={rs.slot.kind} rs={rs} onOpen={onOpen} />)}
      </svg>
      {slots.map((rs) => <RoomLabel key={rs.slot.kind} rs={rs} onOpen={onOpen} />)}
    </div>
  );
}
