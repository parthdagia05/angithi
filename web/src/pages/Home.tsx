import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FlaskConical, Radio, X } from 'lucide-react';
import { api } from '../api';
import { usePoll, useNow } from '../hooks';
import { useLang } from '../i18n';
import { SLOTS, VB, roomCenter } from '../houseLayout';
import { STATUS_COLOR, StatusBadge, displayStatus, isLive, useAge } from '../status';
import { houseSummary } from '../summary';
import type { Alert, Room } from '../types';
import House, { type ResolvedSlot } from '../components/House';
import AlertBanner from '../components/AlertBanner';
import SimulatorPanel from '../components/SimulatorPanel';

/** Home: the whole house at once. Room status is read straight off the drawing; panels sit in its empty corners. */
export default function Home() {
  const { t } = useLang();
  const now = useNow();
  const age = useAge();
  const navigate = useNavigate();
  const cfg = usePoll(() => api.getConfig(), 60000, [], 'config');
  const roomsQ = usePoll(() => api.getRooms(), 3000, [], 'rooms');
  const alertsQ = usePoll(() => api.getAlerts(20), 3000, [], 'alerts');
  const [simOpen, setSimOpen] = useState(false);
  const location = useLocation();
  // Camera: a point on the house (in %) to zoom into. Arriving from a room starts zoomed in and pulls back out.
  type Cam = { x: number; y: number; on: boolean };
  const camFor = (deviceId?: string): Cam | null => {
    const s = deviceId ? SLOTS.find((q) => q.deviceId === deviceId) : undefined; // rooms with no device never match
    if (!s) return null;
    const [cx, cy] = roomCenter(s);
    return { x: (cx / VB.w) * 100, y: (cy / VB.h) * 100, on: true };
  };
  const [cam, setCam] = useState<Cam | null>(() => camFor((location.state as { from?: string } | null)?.from));
  const timer = useRef<number>(0);
  useEffect(() => {
    if (!cam?.on) return;
    if (!(location.state as { from?: string } | null)?.from) return; // only the pull-back-out case
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setCam((c) => (c ? { ...c, on: false } : c))));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const rooms: Room[] = roomsQ.data ?? [];
  const config = cfg.data;

  if (!roomsQ.data || !config) {
    return <div className="center-note">{roomsQ.error ? <>{t('errorGeneric')} <button className="btn" onClick={roomsQ.reload}>{t('retry')}</button></> : t('loading')}</div>;
  }

  const slots: ResolvedSlot[] = SLOTS.map((slot) => ({ slot, room: rooms.find((r) => r.deviceId === slot.deviceId) }));
  const alerts: Alert[] = alertsQ.data ?? [];
  // An alert is active only while a room still points at it (the workflow clears activeAlertId when it ends).
  const active = alerts.find((a) => isLive(a) && rooms.some((r) => r.activeAlertId === a.alertId));
  const { tone, title, sub } = houseSummary(rooms, t);
  const alarm = !!active || tone === 'danger' || tone === 'critical';

  // Highest live reading across rooms that are actually reporting.
  const live = rooms.filter((r) => r.online && r.co_ppm != null);
  const top = live.reduce<Room | null>((m, r) => (!m || (r.co_ppm ?? 0) > (m.co_ppm ?? 0) ? r : m), null);
  const open = (r: Room) => {
    const to = `/rooms/${encodeURIComponent(r.deviceId)}`;
    const next = camFor(r.deviceId);
    if (cam?.on) return;
    if (!next || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { navigate(to, { state: { zoom: false } }); return; }
    setCam(next); // zoom the camera into the room, then show the room page
    timer.current = window.setTimeout(() => navigate(to, { state: { zoom: true } }), 560);
  };
  // translate first (centre the room), then scale about the room itself
  const camStyle = cam ? { transformOrigin: `${cam.x}% ${cam.y}%`, transform: cam.on ? `translate(${50 - cam.x}%, ${50 - cam.y}%) scale(2.7)` : 'none' } : undefined;

  return (
    <div className={'home' + (alarm ? ' alarm' : '') + (cam?.on ? ' zoomed' : '')} style={{ ['--tone' as string]: STATUS_COLOR[tone] }}>
      <div className="stage">
        <div className="house-wrap" style={camStyle}><House slots={slots} onOpen={open} alarm={alarm} /></div>

        {/* top-left: how is the house doing, and is everything connected */}
        <section className="panel p-tl" aria-label={t('overallCo')}>
          <small className="eyebrow">{t('overallCo')}</small>
          <div className="co-big" style={{ ['--c' as string]: top ? STATUS_COLOR[displayStatus(top)] : STATUS_COLOR.offline }}>
            {top ? Math.round(top.co_ppm ?? 0) : '—'}<small>{t('ppm')}</small>
          </div>
          {top && (
            <div className="co-where">{top.name}
              <span className={'src ' + (top.source === 'simulator' ? 'sim' : 'real')}>{top.source === 'simulator' ? t('simulated') : t('sensorChip')}</span>
            </div>
          )}
          <h1 className="p-title">{title}</h1>
          <p className="p-sub">{sub}</p>
          <ul className="devs" aria-label={t('deviceHealth')}>
            {rooms.map((r) => {
              const a = r.lastTs ? Math.max(0, Math.round(now / 1000 - r.lastTs)) : null;
              return (
                <li key={r.deviceId}>
                  <i className={'dot' + (r.online ? ' on' : '')} />
                  <span>{r.name}</span>
                  <em><Radio size={12} aria-hidden />{r.online ? age(a) : `${t('offline')} · ${age(a)}`}</em>
                </li>
              );
            })}
          </ul>
        </section>

        {/* top-right: the incident, only while one is running */}
        <div className={'p-tr' + (active ? ' urgent' : '')}>
          {active
            ? <AlertBanner compact alert={active} config={config} onAck={() => { alertsQ.reload(); roomsQ.reload(); }} />
            : <section className="panel quiet"><small className="eyebrow">{t('incidentTitle')}</small><p>{t('noActive')}</p></section>}
          {active && !config.notifyEnabled && <p className="note">{t('notifyOff')}</p>}
        </div>

        {/* bottom-left: honesty first, then the demo tools */}
        <section className="p-bl">
          <p className="disc">{t('notCertified')}</p>
          <div className="legend"><span className="src real">{t('sensorChip')}</span><span className="src sim">{t('simulated')}</span></div>
          <button className="btn btn-ghost" onClick={() => setSimOpen(true)}><FlaskConical size={16} /> {t('openSim')}</button>
        </section>

        {/* phones: the side labels are hidden, so list the rooms here */}
        <ul className="room-chips">
          {slots.map(({ slot, room }) => {
            const st = room ? displayStatus(room) : null;
            return (
              <li key={slot.kind}>
                <button disabled={!room} onClick={() => room && open(room)} style={{ ['--c' as string]: st ? STATUS_COLOR[st] : '#8a8f98' }}>
                  <b>{room?.name ?? slot.label}</b>
                  {room && st ? <><span className="rc-ppm">{room.co_ppm == null || st === 'offline' ? '—' : Math.round(room.co_ppm)}<small>{t('ppm')}</small></span><StatusBadge status={st} /></> : <small>{t('noSensor')}</small>}
                  {room?.source === 'simulator' && <span className="src sim">{t('simulated')}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {simOpen && (
        <div className="sheet" role="dialog" aria-modal="true" aria-label={t('openSim')} onClick={(e) => e.target === e.currentTarget && setSimOpen(false)}>
          <div className="sheet-body">
            <button className="btn btn-ghost sheet-x" onClick={() => setSimOpen(false)} aria-label={t('closeSim')}><X size={16} /> {t('closeSim')}</button>
            <SimulatorPanel rooms={rooms} config={config} />
          </div>
        </div>
      )}
      <Link to="/family" className="sr-only">{t('incidentDetails')}</Link>
    </div>
  );
}
