import { useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, Droplets, MapPin, Radio, Thermometer } from 'lucide-react';
import { api } from '../api';
import { usePoll, useNow } from '../hooks';
import { useLang } from '../i18n';
import { SLOTS } from '../houseLayout';
import { MSG_KEY, STATUS_COLOR, StatusBadge, displayStatus, isLive, useAge } from '../status';
import type { Alert, Reading, Room } from '../types';
import Activity from '../components/Activity';
import AlertBanner from '../components/AlertBanner';
import Gauge from '../components/Gauge';
import RoomView from '../components/RoomView';

const RANGES = [{ min: 15, key: 'range15' }, { min: 60, key: 'range60' }, { min: 360, key: 'range360' }] as const;

/** /rooms/:id — one room in detail. /rooms alone jumps to the room that needs attention (or the first one). */
export default function Rooms() {
  const { t } = useLang();
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const now = useNow();
  const age = useAge();
  const cfg = usePoll(() => api.getConfig(), 60000, [], 'config');
  const roomsQ = usePoll(() => api.getRooms(), 3000, [], 'rooms');
  const alertsQ = usePoll(() => api.getAlerts(20), 3000, [], 'alerts');
  const [mins, setMins] = useState<number>(15);
  const rooms: Room[] = roomsQ.data ?? [];
  const config = cfg.data;
  const room = rooms.find((r) => r.deviceId === id);

  const readingsQ = usePoll<Reading[]>(() => (id ? api.getReadings(id, mins) : Promise.resolve([])), 3000, [id, mins], `readings:${id}:${mins}`);
  const chartData = useMemo(() => (readingsQ.data ?? []).map((p) => ({ ts: p.ts, ppm: p.co_ppm })), [readingsQ.data]);

  if (!roomsQ.data || !config) {
    return <div className="center-note">{roomsQ.error ? <>{t('errorGeneric')} <button className="btn" onClick={roomsQ.reload}>{t('retry')}</button></> : t('loading')}</div>;
  }
  if (!rooms.length) return <div className="center-note">{t('noRooms')}</div>;
  if (!room) {
    const first = rooms.find((r) => r.activeAlertId) ?? rooms[0];
    return <Navigate to={`/rooms/${encodeURIComponent(first.deviceId)}`} replace />;
  }

  const status = displayStatus(room);
  const color = STATUS_COLOR[status];
  const slot = SLOTS.find((s) => s.deviceId === room.deviceId);
  const ago = room.lastTs ? Math.max(0, Math.round(now / 1000 - room.lastTs)) : null;
  const alerts: Alert[] = alertsQ.data ?? [];
  const roomAlerts = alerts.filter((a) => a.deviceId === room.deviceId);
  const active = alerts.find((a) => isLive(a) && a.alertId === room.activeAlertId);
  const th = config.thresholds;
  const yMax = Math.max(250, ...chartData.map((d) => d.ppm + 10));
  const sim = room.source === 'simulator';
  const fromHouse = (location.state as { zoom?: boolean } | null)?.zoom;

  return (
    <div className="room-page" style={{ ['--c' as string]: color }}>
      <div className="rp-bar">
        <button className="btn btn-ghost" onClick={() => navigate('/', { state: { from: room.deviceId } })}><ArrowLeft size={16} /> {t('backHouse')}</button>
        <div className="rp-tabs" role="tablist" aria-label={t('navRooms')}>
          {rooms.map((r) => {
            const st = displayStatus(r);
            return (
              <button key={r.deviceId} role="tab" aria-selected={r.deviceId === room.deviceId} className={'rp-tab' + (r.deviceId === room.deviceId ? ' on' : '')}
                style={{ ['--c' as string]: STATUS_COLOR[st] }} onClick={() => navigate(`/rooms/${encodeURIComponent(r.deviceId)}`)}>
                <i className="dot" style={{ background: STATUS_COLOR[st] }} />{r.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rp-grid">
        <div className="rp-main">
        {/* the room itself */}
        <section className={'rp-stage' + (fromHouse ? ' enter' : '') + (status === 'danger' || status === 'critical' ? ' alarm' : '')} key={room.deviceId}>
          {slot ? <div className="rp-view"><RoomView slot={slot} status={status} /></div> : <div className="center-note">{t('noDrawing')}</div>}
          <div className="rp-title">
            <h1>{room.name}</h1>
            <StatusBadge status={status} large />
            <span className={'src ' + (sim ? 'sim' : 'real')}>{sim ? t('simulated') : t('sensorChip')}</span>
          </div>
        </section>

        <section className="card rp-chart">
          <header>
            <h2>{t('coChartTitle')}</h2>
            <div className="seg" role="group" aria-label={t('coChartTitle')}>
              {RANGES.map((r) => <button key={r.min} className={mins === r.min ? 'on' : ''} aria-pressed={mins === r.min} onClick={() => setMins(r.min)}>{t(r.key)}</button>)}
            </div>
            {sim && <span className="src sim">{t('simulated')}</span>}
          </header>
          <div className="chart-wrap">
            {chartData.length === 0 && <div className="chart-empty">{t('noReadings')}</div>}
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 28, bottom: 0, left: -18 }}>
                <defs>
                  <linearGradient id="rg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.5} /><stop offset="100%" stopColor={color} stopOpacity={0.02} /></linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,.05)" vertical={false} />
                <XAxis dataKey="ts" type="number" scale="time" domain={[Math.floor(now / 1000) - mins * 60, Math.floor(now / 1000)]} allowDataOverflow
                  tickFormatter={(v) => new Date(v * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} stroke="#6b7788" fontSize={11} tickLine={false} minTickGap={40} />
                <YAxis domain={[0, yMax]} ticks={[0, th.warn, th.danger, th.critical]} stroke="#6b7788" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: '#0b1017', border: '1px solid #243044', borderRadius: 10 }}
                  labelFormatter={(v) => new Date(Number(v) * 1000).toLocaleTimeString()} formatter={(v) => [`${v} ppm`, 'CO']} />
                {([['warn', th.warn], ['danger', th.danger], ['critical', th.critical]] as const).map(([k, v]) => (
                  <ReferenceLine key={k} y={v} stroke={STATUS_COLOR[k]} strokeDasharray="4 4" strokeOpacity={0.6} label={{ value: `${v}`, fill: STATUS_COLOR[k], fontSize: 11, position: 'right' }} />
                ))}
                {/* simulated data is drawn dashed so it can never be mistaken for a real sensor line */}
                <Area type="linear" dataKey="ppm" stroke={color} strokeWidth={2.5} strokeDasharray={sim ? '7 5' : undefined} fill="url(#rg)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        </div>
        <div className="rp-side">
          {active && <AlertBanner compact alert={active} config={config} onAck={() => { alertsQ.reload(); roomsQ.reload(); }} />}
          <section className="card rp-now">
            <Gauge ppm={status === 'offline' ? null : room.co_ppm} status={status} thresholds={th} unit={t('ppm')} />
            <p className="gauge-msg">{t(MSG_KEY[status])}</p>
            <div className="env">
              <span><Thermometer size={16} aria-hidden />{room.temp_c ?? '—'}°C</span>
              <span><Droplets size={16} aria-hidden />{room.humidity ?? '—'}%</span>
            </div>
          </section>
          <section className="card rp-dev">
            <header><h2>{t('deviceHealth')}</h2></header>
            <ul className="rp-health">
              <li><i className={'dot' + (room.online ? ' on' : '')} /><b>{room.online ? t('sensorOnline') : t('sensorOffline')}</b></li>
              <li><Radio size={14} aria-hidden /><span>{t('lastReading')}</span><em>{room.lastTs ? `${age(ago)} · ${new Date(room.lastTs * 1000).toLocaleTimeString()}` : '—'}</em></li>
              <li><span className={'src ' + (sim ? 'sim' : 'real')}>{sim ? t('simulated') : t('sensorChip')}</span><em>{sim ? t('simDevice') : t('dataSource')}</em></li>
              <li><MapPin size={14} aria-hidden /><span>{slot?.sensor ? t('sensorPosSet') : t('sensorPosNone')}</span></li>
            </ul>
          </section>
        <section className="card rp-time">
          <header><h2>{t('roomTimeline')}</h2></header>
          <Activity alerts={roomAlerts} limit={8} />
        </section>
        </div>
      </div>
    </div>
  );
}
