import { useEffect, useMemo, useRef, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Droplets, Thermometer, Wind, DoorOpen, Flame, ShieldCheck, ShieldAlert, WifiOff, Radio, FlaskConical } from 'lucide-react';
import { api } from '../api';
import { usePoll, useNow } from '../hooks';
import { fmt, useLang } from '../i18n';
import type { Alert, Reading, Room, Status } from '../types';
import { MSG_KEY, STATUS_COLOR, StatusBadge, displayStatus, isLive, useAge } from '../status';
import AlertBanner from '../components/AlertBanner';
import Activity from '../components/Activity';
import Gauge from '../components/Gauge';
import RoomCard from '../components/RoomCard';
import SimulatorPanel from '../components/SimulatorPanel';

const MINUTES = 15;
const RANK: Record<Status, number> = { offline: 1, safe: 0, warn: 2, danger: 3, critical: 4 };

export default function Dashboard() {
  const { t } = useLang();
  const now = useNow();
  const age = useAge();
  const cfg = usePoll(() => api.getConfig(), 60000);
  const roomsQ = usePoll(() => api.getRooms(), 3000);
  const alertsQ = usePoll(() => api.getAlerts(8), 3000);
  const rooms: Room[] = roomsQ.data ?? [];
  const config = cfg.data;

  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => {
    if (!sel && rooms.length) setSel((rooms.find((r) => r.activeAlertId) ?? rooms[0]).deviceId);
  }, [rooms, sel]);
  // When a new incident starts, jump the detail view to the room that needs attention.
  const focusedAlert = useRef<string | null>(null);
  useEffect(() => {
    const hot = rooms.find((r) => r.activeAlertId);
    if (hot && hot.activeAlertId !== focusedAlert.current) { focusedAlert.current = hot.activeAlertId; setSel(hot.deviceId); }
    if (!hot) focusedAlert.current = null;
  }, [rooms]);
  const room = rooms.find((r) => r.deviceId === sel) ?? rooms[0];

  // Readings for every room (sparklines for all, big chart for the selected one).
  const ids = rooms.map((r) => r.deviceId).join(',');
  const readingsQ = usePoll(async () => {
    const out: Record<string, Reading[]> = {};
    await Promise.all(rooms.map(async (r) => { out[r.deviceId] = await api.getReadings(r.deviceId, MINUTES); }));
    return out;
  }, 3000, [ids]);
  const readings = readingsQ.data ?? {};

  const alerts: Alert[] = alertsQ.data ?? [];
  // An alert is active only while a room points at it (the workflow clears activeAlertId when it ends).
  const active = alerts.find((a) => isLive(a) && rooms.some((r) => r.activeAlertId === a.alertId));

  const chartData = useMemo(
    () => (readings[room?.deviceId ?? ''] ?? []).map((p) => ({ ts: p.ts, ppm: p.co_ppm })),
    [readings, room],
  );

  if (!config || !room) {
    return <div className="center-note">{roomsQ.error ? <>{t('errorGeneric')} <button className="btn" onClick={roomsQ.reload}>{t('retry')}</button></> : t('loading')}</div>;
  }

  // ---- house-level summary: the one sentence a person should read first ----
  const worst = rooms.reduce<Room | null>((w, r) => (!w || RANK[displayStatus(r)] > RANK[displayStatus(w)] ? r : w), null)!;
  const offlineRooms = rooms.filter((r) => !r.online);
  let tone: Status = displayStatus(worst);
  let title: string, sub: string;
  if (tone === 'critical') { title = fmt(t('heroCritical'), { room: worst.name }); sub = t('heroCriticalSub'); }
  else if (tone === 'danger') { title = fmt(t('heroDanger'), { room: worst.name }); sub = t('heroDangerSub'); }
  else if (tone === 'warn') { title = fmt(t('heroWarn'), { room: worst.name }); sub = t('heroWarnSub'); }
  else if (offlineRooms.length === rooms.length) { tone = 'offline'; title = t('heroAllOffline'); sub = t('heroOfflineSub'); }
  else if (offlineRooms.length) { tone = 'offline'; title = fmt(t('heroOffline'), { room: offlineRooms[0].name }); sub = t('heroOfflineSub'); }
  else { tone = 'safe'; title = t('heroSafe'); sub = t('heroSafeSub'); }
  const toneColor = STATUS_COLOR[tone];
  const HeroIcon = tone === 'safe' ? ShieldCheck : tone === 'offline' ? WifiOff : ShieldAlert;
  const simCount = rooms.filter((r) => r.source === 'simulator').length;
  const liveCount = rooms.length - offlineRooms.length;

  const roomStatus = displayStatus(room);
  const color = STATUS_COLOR[roomStatus];
  const ago = room.lastTs ? Math.max(0, Math.round(now / 1000 - room.lastTs)) : null;
  const yMax = Math.max(250, ...chartData.map((d) => d.ppm + 10));
  const th = config.thresholds;

  return (
    <div className="dash" style={{ ['--tone' as string]: toneColor }}>
      {/* 1 · state of the house */}
      <section className="hero" style={{ ['--c' as string]: toneColor }}>
        <div className="hero-icon"><HeroIcon size={34} aria-hidden /></div>
        <div className="hero-text">
          <h1>{title}</h1>
          <p>{sub}</p>
          <div className="hero-meta">
            <span>{rooms.length} {t('rooms').toLowerCase()}</span>
            <span><i className={'dot' + (liveCount > 0 ? ' on' : '')} />{liveCount} {t('live')}</span>
            {simCount > 0 && <span><FlaskConical size={13} />{simCount} {t('simulated').toLowerCase()}</span>}
          </div>
        </div>
        <div className={'sync' + (roomsQ.error ? ' lost' : '')}><i className="dot on" />{roomsQ.error ? t('connLost') : t('syncing')}</div>
      </section>

      {/* 2 · incident (only while something is happening) */}
      {active && <AlertBanner alert={active} config={config} onAck={() => { alertsQ.reload(); roomsQ.reload(); }} />}
      {!config.notifyEnabled && active && <p className="note wide">{t('notifyOff')}</p>}

      {/* 3 · every room at a glance */}
      <div className="rooms">
        {rooms.map((r) => (
          <RoomCard key={r.deviceId} room={r} readings={readings[r.deviceId] ?? []} selected={r.deviceId === room.deviceId}
            onSelect={() => setSel(r.deviceId)} now={now} />
        ))}
      </div>

      {/* 4 · selected room, in detail */}
      <section className="card c-gauge" style={{ ['--c' as string]: color }}>
        <header><h2>{room.name}</h2><StatusBadge status={roomStatus} large /></header>
        <Gauge ppm={roomStatus === 'offline' ? null : room.co_ppm} status={roomStatus} thresholds={th} unit={t('ppm')} />
        <p className="gauge-msg">{t(MSG_KEY[roomStatus])}</p>
        <div className="env">
          <span><Thermometer size={16} />{room.temp_c ?? '—'}°C</span>
          <span><Droplets size={16} />{room.humidity ?? '—'}%</span>
        </div>
      </section>

      <section className="card c-chart">
        <header><h2>{t('liveCoChart')}</h2>
          {room.source === 'simulator' && <span className="src sim">{t('simulated')}</span>}
        </header>
        <div className="chart-wrap">
          {chartData.length === 0 && <div className="chart-empty">{t('noReadings')}</div>}
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 28, bottom: 0, left: -18 }}>
              <defs>
                <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.5} />
                  <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,.05)" vertical={false} />
              <XAxis dataKey="ts" type="number" scale="time" domain={[Math.floor(now / 1000) - MINUTES * 60, Math.floor(now / 1000)]} allowDataOverflow
                tickFormatter={(v) => new Date(v * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                stroke="#6b7788" fontSize={11} tickLine={false} minTickGap={40} />
              <YAxis domain={[0, yMax]} ticks={[0, th.warn, th.danger, th.critical]} stroke="#6b7788" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ background: '#0b1017', border: '1px solid #243044', borderRadius: 10 }}
                labelFormatter={(v) => new Date(Number(v) * 1000).toLocaleTimeString()} formatter={(v) => [`${v} ppm`, 'CO']} />
              {([['warn', th.warn], ['danger', th.danger], ['critical', th.critical]] as const).map(([k, v]) => (
                <ReferenceLine key={k} y={v} stroke={STATUS_COLOR[k]} strokeDasharray="4 4" strokeOpacity={0.6}
                  label={{ value: `${v}`, fill: STATUS_COLOR[k], fontSize: 11, position: 'right' }} />
              ))}
              <Area type="linear" dataKey="ppm" stroke={color} strokeWidth={2.5} fill="url(#g)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 5 · what happened, and is everything connected */}
      <section className="card c-act">
        <header><h2>{t('activity')}</h2></header>
        <Activity alerts={alerts} />
      </section>

      <section className="card c-health">
        <header><h2>{t('deviceHealth')}</h2></header>
        <ul className="health">
          {rooms.map((r) => {
            const a = r.lastTs ? Math.max(0, Math.round(now / 1000 - r.lastTs)) : null;
            return (
              <li key={r.deviceId}>
                <span className={'dot' + (r.online ? ' on' : '')} />
                <div>
                  <b>{r.name}</b>
                  <small>{r.online ? t('sensorOnline') : t('sensorOffline')} · {r.source === 'simulator' ? t('simDevice') : t('sensorChip')}</small>
                </div>
                <span className="seen"><Radio size={13} />{age(a)}</span>
              </li>
            );
          })}
        </ul>
        <small className="muted">{t('updated')} {age(ago)} · {room.name}</small>
      </section>

      <section className="card c-tips">
        <header><h2>{t('tips')}</h2></header>
        <ul className="tips">
          <li><Flame size={18} />{t('tipsDefault1')}</li>
          <li><DoorOpen size={18} />{t('tipsDefault2')}</li>
          <li><Wind size={18} />{t('tipsDefault3')}</li>
        </ul>
      </section>

      <div className="c-sim"><SimulatorPanel rooms={rooms} config={config} /></div>
    </div>
  );
}
