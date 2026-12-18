import { useEffect, useRef, useState } from 'react';
import { FlaskConical, Play, Square, Clapperboard } from 'lucide-react';
import { api } from '../api';
import type { Config, Room, Status } from '../types';
import { useLang } from '../i18n';
import { StatusBadge, SimChip } from '../status';

export default function SimulatorPanel({ rooms, config }: { rooms: Room[]; config: Config }) {
  const { t } = useLang();
  const [deviceId, setDeviceId] = useState('room-02');
  const [ppm, setPpm] = useState(10);
  const [auto, setAuto] = useState(false);
  const [last, setLast] = useState<{ status: Status; alertId: string | null } | null>(null);
  const [demo, setDemo] = useState<number | null>(null); // index into DEMO while the story plays
  const [demoDone, setDemoDone] = useState(false);
  const ppmRef = useRef(ppm);
  ppmRef.current = ppm;
  const max = 300;
  const { warn, danger, critical } = config.thresholds;

  const send = async (v = ppmRef.current) => {
    try { setLast(await api.postReading(deviceId, v)); } catch { /* shown by dashboard poll */ }
  };
  useEffect(() => {
    if (!auto) return;
    send();
    const id = setInterval(() => send(), 3000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, deviceId]);

  // Guided story on the selected room. Every value goes through the same simulator path (source:"simulator").
  const DEMO: [number, Parameters<typeof t>[0]][] = [
    [Math.round(warn * 0.3), 'demoStep1'], [Math.round(warn * 1.3), 'demoStep2'], [Math.round(danger * 0.8), 'demoStep3'],
    [Math.round(danger * 1.5), 'demoStep4'], [Math.round(danger * 1.6), 'demoStep5'], [Math.round(critical * 1.25), 'demoStep6'],
  ];
  useEffect(() => {
    if (demo == null) return;
    setPpm(DEMO[demo][0]);
    send(DEMO[demo][0]);
    const id = setTimeout(() => {
      if (demo + 1 < DEMO.length) setDemo(demo + 1); else { setDemo(null); setDemoDone(true); }
    }, 4500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, deviceId]);

  const presets: [string, number][] = [
    [t('presetSafe'), 10], [t('presetWarn'), 60], [t('presetDanger'), 150], [t('presetCritical'), 250],
  ];
  const pct = (v: number) => (v / max) * 100;

  return (
    <details className="card sim" open>
      <summary><FlaskConical size={16} /> {t('simulator')} <SimChip /></summary>
      <p className="muted">{t('simNote')}</p>
      <div className="demo-bar">
        <div>
          <b><Clapperboard size={15} /> {t('demoTitle')}</b>
          <small>{demo != null ? <><i className="rec" />{t(DEMO[demo][1])} · {DEMO[demo][0]} {t('ppm')}</> : demoDone ? t('demoDone') : t('demoHint')}</small>
        </div>
        {demo == null
          ? <button className="btn" onClick={() => { setAuto(false); setDemoDone(false); setDemo(0); }}><Play size={15} /> {t('demoRun')}</button>
          : <button className="btn btn-ghost" onClick={() => setDemo(null)}><Square size={14} /> {t('demoStop')}</button>}
      </div>
      <div className="sim-row">
        <select value={deviceId} onChange={(e) => setDeviceId(e.target.value)} aria-label="Room">
          {rooms.map((r) => <option key={r.deviceId} value={r.deviceId}>{r.name} ({r.deviceId})</option>)}
        </select>
        <div className="sim-value">{ppm} <small>{t('ppm')}</small></div>
      </div>
      <div className="slider">
        <div
          className="zones"
          style={{
            background: `linear-gradient(90deg,#6bc9a0 ${pct(warn)}%,#e6b25a ${pct(warn)}% ${pct(danger)}%,#e8814a ${pct(danger)}% ${pct(critical)}%,#e2647a ${pct(critical)}%)`,
          }}
        />
        <input type="range" min={0} max={max} value={ppm} onChange={(e) => setPpm(+e.target.value)} aria-label="CO ppm" />
        <div className="ticks">
          {[warn, danger, critical].map((v) => <span key={v} style={{ left: `${pct(v)}%` }}>{v}</span>)}
        </div>
      </div>
      <div className="sim-presets">
        {presets.map(([label, v]) => (
          <button key={label} className="btn btn-ghost" onClick={() => { setPpm(v); send(v); }}>{label} {v}</button>
        ))}
      </div>
      <div className="sim-actions">
        <button className="btn" onClick={() => send()}>{t('sendOnce')}</button>
        <button className="btn btn-ghost" onClick={() => setAuto(!auto)}>
          {auto ? <><Square size={14} /> {t('stop')}</> : <><Play size={14} /> {t('autoSend')}</>}
        </button>
        {last && <span className="muted">{t('simResult')}: <StatusBadge status={last.status} /></span>}
      </div>
    </details>
  );
}
