import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { usePoll } from '../hooks';
import { useLang } from '../i18n';
import type { Alert } from '../types';
import Timeline from '../components/Timeline';
import { isLive } from '../status';


export default function Family() {
  const { t } = useLang();
  const [params] = useSearchParams();
  const focus = params.get('alert');
  const cfg = usePoll(() => api.getConfig(), 60000);
  const q = usePoll(() => api.getAlerts(20), 3000);
  const roomsQ = usePoll(() => api.getRooms(), 3000);
  // Active = a room still points at the alert (the workflow clears it when it ends).
  const activeIds = new Set((roomsQ.data ?? []).map((r) => r.activeAlertId).filter(Boolean));
  const OPEN = (a: Alert) => activeIds.has(a.alertId) && isLive(a);
  const [name, setName] = useState(localStorage.getItem('ackName') ?? '');
  const focusRef = useRef<HTMLElement>(null);
  const alerts = q.data ?? [];

  useEffect(() => { focusRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [focus, alerts.length]);

  const ack = async (a: Alert) => {
    let by = name.trim();
    if (!by) { by = window.prompt(t('askName'))?.trim() ?? ''; if (!by) return; setName(by); }
    localStorage.setItem('ackName', by);
    await api.ackAlert(a.alertId, by);
    q.reload(); roomsQ.reload();
  };

  const active = alerts.filter(OPEN);
  const cfgData = cfg.data;

  const card = (a: Alert) => (
    <article key={a.alertId} ref={a.alertId === focus ? focusRef : undefined}
      className={'card alert-card' + (OPEN(a) ? ' open' : '') + (a.alertId === focus ? ' focus' : '')}>
      <header>
        <h2>{a.roomName}</h2>
        <span className="muted">{new Date(a.createdAt).toLocaleString()}</span>
      </header>
      <p className="muted">
        {t('trigger')}: {a.trigger === 'sensor' ? t('triggerSensor') : t('triggerPhoto')}{a.peakCoPpm != null && <> · {t('peak')} {Math.round(a.peakCoPpm)} {t('ppm')}</>}
        {a.status === 'ACKED' && <> · {t('acked')} {a.ackedBy}</>}
        {a.status === 'RESOLVED' && <> · {t('resolved')}</>}
      </p>
      {cfgData && <Timeline alert={a} config={cfgData} />}
      {OPEN(a) && <button className="btn btn-safe btn-big" onClick={() => ack(a)}>{t('ack')}</button>}
    </article>
  );

  return (
    <div className="family">
      <h1>{t('familyTitle')}</h1>
      {active.length > 0 && <><h3>{t('activeAlert')}</h3>{active.map(card)}</>}
      <h3>{t('history')}</h3>
      {alerts.length === 0 ? <p className="muted">{t('noAlerts')}</p> : alerts.filter((a) => !OPEN(a)).map(card)}
    </div>
  );
}
