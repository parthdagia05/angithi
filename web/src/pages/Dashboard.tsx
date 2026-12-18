import { useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Droplets, Thermometer, Clock, Radio, Wind, DoorOpen, Flame } from 'lucide-react';
import { api } from '../api';
import { usePoll, useNow } from '../hooks';
import { useLang } from '../i18n';
import type { Alert, Config, Reading, Room, Status } from '../types';
import { Face, MSG_KEY, SimChip, STATUS_COLOR, StatusBadge, displayStatus, isLive, useAge } from '../status';
import AlertBanner from '../components/AlertBanner';
import Timeline from '../components/Timeline';
import SimulatorPanel from '../components/SimulatorPanel';

const MINUTES = 15;
const BUCKETS = 12;

function statusFor(ppm: number, c: Config): Status {
  const t = c.thresholds;
  return ppm >= t.critical ? 'critical' : ppm >= t.danger ? 'danger' : ppm >= t.warn ? 'warn' : 'safe';
}

export default function Dashboard() {
  const { t } = useLang();
  const now = useNow();
  const age = useAge();
  const cfg = usePoll(() => api.getConfig(), 60000);
  const roomsQ = usePoll(() => api.getRooms(), 3000);
  const alertsQ = usePoll(() => api.getAlerts(5), 3000);
  const rooms: Room[] = roomsQ.data ?? [];
  const config = cfg.data;

  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => {
    if (!sel && rooms.length) setSel((rooms.find((r) => r.activeAlertId) ?? rooms[0]).deviceId);
  }, [rooms, sel]);
  const room = rooms.find((r) => r.deviceId === sel) ?? rooms[0];

  // Readings for every room (chart for the selected one, heat strip for all).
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
  const timelineAlert = active ?? alerts.find((a) => a.deviceId === room?.deviceId);

  const chartData = useMemo(
    () => (readings[room?.deviceId ?? ''] ?? []).map((p) => ({ ts: p.ts, ppm: p.co_ppm })),
    [readings, room],
  );

  if (!config || !room) {
    return <div className="center-note">{roomsQ.error ? <>{t('errorGeneric')} <button className="btn" onClick={roomsQ.reload}>{t('retry')}</button></> : t('loading')}</div>;
  }

  const roomStatus = displayStatus(room);
  const color = STATUS_COLOR[roomStatus];
  const ago = room.lastTs ? Math.max(0, Math.round(now / 1000 - room.lastTs)) : null;
  const yMax = Math.max(250, ...chartData.map((d) => d.ppm + 10));

  const heat = (id: string) => {
    const pts = readings[id] ?? [];
    const end = now / 1000;
    const span = (MINUTES * 60) / BUCKETS;
    return Array.from({ length: BUCKETS }, (_, i) => {
      const from = end - (BUCKETS - i) * span;
      const inB = pts.filter((p) => p.ts >= from && p.ts < from + span).map((p) => p.co_ppm);
      return inB.length ? Math.max(...inB) : null;
    });
  };

  return (
    <div className="dash">
      {active && <AlertBanner alert={active} onAck={() => { alertsQ.reload(); roomsQ.reload(); }} />}

      {/* Live chart (map slot in the reference) */}
      <section className="card c-chart">
        <header>
          <h2>{t('liveCoChart')}</h2>
          <div className="pills" role="tablist">
            {rooms.map((r) => (
              <button key={r.deviceId} role="tab" aria-selected={r.deviceId === room.deviceId}
                className={'pill' + (r.deviceId === room.deviceId ? ' on' : '')} onClick={() => setSel(r.deviceId)}>
                <i style={{ background: STATUS_COLOR[displayStatus(r)] }} /> {r.name}
              </button>
            ))}
          </div>
        </header>
        <div className="chart-wrap">
          {chartData.length === 0 && <div className="chart-empty">{t('noReadings')}</div>}
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 28, bottom: 0, left: -18 }}>
              <defs>
                <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.55} />
                  <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
              <XAxis dataKey="ts" type="number" scale="time" domain={[Math.floor(now / 1000) - MINUTES * 60, Math.floor(now / 1000)]} allowDataOverflow
                tickFormatter={(v) => new Date(v * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                stroke="#6b7788" fontSize={11} tickLine={false} minTickGap={40} />
              <YAxis domain={[0, yMax]} ticks={[0, config.thresholds.warn, config.thresholds.danger, config.thresholds.critical]} stroke="#6b7788" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ background: '#0b1017', border: '1px solid #243044', borderRadius: 10 }}
                labelFormatter={(v) => new Date(Number(v) * 1000).toLocaleTimeString()} formatter={(v) => [`${v} ppm`, 'CO']} />
              {([['warn', config.thresholds.warn], ['danger', config.thresholds.danger], ['critical', config.thresholds.critical]] as const).map(([k, v]) => (
                <ReferenceLine key={k} y={v} stroke={STATUS_COLOR[k]} strokeDasharray="4 4" strokeOpacity={0.7}
                  label={{ value: `${v}`, fill: STATUS_COLOR[k], fontSize: 11, position: 'right' }} />
              ))}
              <Area type="linear" dataKey="ppm" stroke={color} strokeWidth={2.5} fill="url(#g)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Live index */}
      <section className="card c-index" style={{ ['--c' as string]: color }}>
        <header><h2>{t('liveCo').toUpperCase()}</h2>{room.source === 'simulator' && <SimChip />}</header>
        <div className="index-row">
          <div className="big">{room.co_ppm == null ? '—' : Math.round(room.co_ppm)}<small>{t('ppm')}</small></div>
          <Face status={roomStatus} />
        </div>
        <StatusBadge status={roomStatus} large />
        <p className="index-msg">{t(MSG_KEY[roomStatus])}</p>
        <small className="muted">{room.name}</small>
      </section>

      <section className="card c-env">
        <header><h2>{t('environment')}</h2></header>
        <div className="stats">
          <div><Thermometer size={22} /><b>{room.temp_c ?? '—'}°C</b><span>{t('temperature')}</span></div>
          <div><Droplets size={22} /><b>{room.humidity ?? '—'}%</b><span>{t('humidity')}</span></div>
          <div><Clock size={22} /><b>{age(ago)}</b><span>{t('updated')}</span></div>
          <div><Radio size={22} /><b>{room.lastTs == null ? '—' : room.source === 'simulator' ? t('simulated') : t('sensor')}</b><span>{t('dataSource')}</span></div>
        </div>
      </section>

      <section className="card c-esc">
        <header><h2>{t('escalation')}</h2></header>
        {timelineAlert ? <Timeline alert={timelineAlert} config={config} /> : <p className="muted">{t('noActive')}</p>}
        {!config.notifyEnabled && <p className="note">{t('notifyOff')}</p>}
      </section>

      <section className="card c-tips">
        <header><h2>{t('tips')}</h2></header>
        <ul className="tips">
          <li><Flame size={18} />{t('tipsDefault1')}</li>
          <li><DoorOpen size={18} />{t('tipsDefault2')}</li>
          <li><Wind size={18} />{t('tipsDefault3')}</li>
        </ul>
      </section>

      <section className="card c-heat">
        <header><h2>{t('heatmap')}</h2></header>
        <div className="heat">
          {rooms.map((r) => (
            <div className="heat-row" key={r.deviceId}>
              <span className="heat-label">{r.name}</span>
              <div className="heat-cells">
                {heat(r.deviceId).map((v, i) => {
                  const s = v == null ? null : statusFor(v, config);
                  return <i key={i} title={v == null ? '' : `${Math.round(v)} ppm`}
                    style={{ background: s ? STATUS_COLOR[s] : 'rgba(255,255,255,.05)', opacity: s ? (s === 'safe' ? 0.35 : 0.95) : 1 }} />;
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="legend">
          {(['safe', 'warn', 'danger', 'critical'] as const).map((s) => <span key={s}><i style={{ background: STATUS_COLOR[s] }} />{t(s)}</span>)}
        </div>
      </section>

      <section className="card c-watch">
        <header><h2>{t('watchlist')}</h2></header>
        <table className="watch">
          <thead><tr><th>{t('location')}</th><th>{t('level')}</th><th>{t('temperature')}</th><th>{t('updated')}</th></tr></thead>
          <tbody>
            {rooms.map((r) => {
              const w = Math.min(100, ((r.co_ppm ?? 0) / 300) * 100);
              const a = r.lastTs ? Math.max(0, Math.round(now / 1000 - r.lastTs)) : null;
              return (
                <tr key={r.deviceId} onClick={() => setSel(r.deviceId)} className={r.deviceId === room.deviceId ? 'sel' : ''}>
                  <td>{r.name} {r.source === 'simulator' && <SimChip />}</td>
                  <td>
                    <div className="bar"><div style={{ width: `${w}%`, background: STATUS_COLOR[displayStatus(r)] }} />
                      <span>{r.co_ppm == null ? '—' : Math.round(r.co_ppm)} · <StatusBadge status={displayStatus(r)} /></span>
                    </div>
                  </td>
                  <td>{r.temp_c ?? '—'}°C</td>
                  <td>{age(a)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <div className="c-sim"><SimulatorPanel rooms={rooms} config={config} /></div>
    </div>
  );
}
