import { GLOW, Scene, TINT } from './House';
import { PLAN, iso, roomCenter, roomOrigin, type Slot } from '../houseLayout';
import type { Status } from '../types';
import { STATUS_COLOR } from '../status';

const pt = (p: [number, number]) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;

/** One room of the house, close up. Same drawing as Home, so the zoom from the house lands on it. */
export default function RoomView({ slot, status }: { slot: Slot; status: Status | null }) {
  const o = roomOrigin(slot);
  const [x0, y0, x1, y1] = [o.x, o.y, o.x + PLAN / 2, o.y + PLAN / 2];
  const pad = 14;
  const minX = iso(x0, y1, 0)[0] - pad, maxX = iso(x1, y0, 0)[0] + pad;
  const minY = iso(x0, y0, 3.5)[1] - pad, maxY = iso(x1, y1, -0.3)[1] + pad;
  const w = maxX - minX, h = maxY - minY;
  const [cx, cy] = roomCenter(slot);
  const alarm = status === 'danger' || status === 'critical';
  const lit = status != null && status !== 'offline';
  const glow = GLOW[status ?? 'safe'];
  const color = status ? STATUS_COLOR[status] : '#8a8f98';
  const diamond = [iso(x0, y1, 0.05), iso(x1, y1, 0.05), iso(x1, y0, 0.05), iso(x0, y0, 0.05)].map(pt).join(' ');
  return (
    <div className={'room-view' + (alarm ? ' alarm' : '') + (lit ? '' : ' dim')} style={{ ['--ar' as string]: w / h }}>
      <svg viewBox={`${minX} ${minY} ${w} ${h}`} role="img" aria-label={slot.label}>
        <defs>
          <radialGradient id="rv-glow" cx=".5" cy=".5" r=".5">
            <stop offset="0" stopColor={glow} stopOpacity={alarm ? 0.6 : 0.42} /><stop offset="1" stopColor={glow} stopOpacity="0" />
          </radialGradient>
        </defs>
        <Scene only={`${slot.col}-${slot.row}`} />
        {lit && <circle cx={cx} cy={cy - 40} r={240} fill="url(#rv-glow)" className="glow" pointerEvents="none" />}
        {status && TINT[status] > 0 && <polygon points={diamond} fill={color} opacity={TINT[status]} className="tint" pointerEvents="none" />}
        {/* only drawn when a real sensor position has been configured in houseLayout.ts */}
        {slot.sensor && (
          <g transform={`translate(${iso(slot.sensor.x, slot.sensor.y, 0.9).join(' ')})`}>
            <rect x={-11} y={-11} width={22} height={22} rx={5} fill="#0c0907" stroke={color} strokeWidth={3.5} />
            <circle r={4} fill={color} />
          </g>
        )}
      </svg>
    </div>
  );
}
