import { AlertTriangle, Camera, Check, Mic, ShieldCheck, Users, Siren } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Alert } from '../types';
import { useLang } from '../i18n';
import { useAge } from '../status';
import { useNow } from '../hooks';

interface Ev { at: number; icon: ReactNode; tone: string; text: string; room: string }

/** One merged, newest-first feed built from alert data we already have (no new API). */
export function buildEvents(alerts: Alert[], t: ReturnType<typeof useLang>['t']): Ev[] {
  const out: Ev[] = [];
  for (const a of alerts) {
    const room = a.roomName;
    const at = (s: string) => new Date(s).getTime();
    out.push(a.trigger === 'photo'
      ? { at: at(a.createdAt), icon: <Camera size={14} />, tone: 'warn', text: t('actPhoto'), room }
      : { at: at(a.createdAt), icon: <AlertTriangle size={14} />, tone: 'bad', text: `${t('actDetected')}${a.peakCoPpm != null ? ` · ${Math.round(a.peakCoPpm)} ${t('ppm')}` : ''}`, room });
    for (const [n, icon, key] of [[1, <Mic size={14} />, 'actVoice'], [2, <Users size={14} />, 'actFamily'], [3, <Siren size={14} />, 'actEmergency']] as const) {
      const recs = a.steps.filter((s) => s.step === n);
      if (!recs.length) continue;
      const sent = n === 1 || recs.some((s) => s.ok === true);
      out.push({ at: at(recs[0].at), icon, tone: sent ? 'ok' : 'muted', text: `${t(key)}${sent ? '' : ` · ${t('actNotSent')}`}`, room });
    }
    if (a.ackedAt) out.push({ at: at(a.ackedAt), icon: <ShieldCheck size={14} />, tone: 'ok', text: `${t('actAcked')} ${a.ackedBy ?? ''}`, room });
    else if (a.resolvedAt) out.push({ at: at(a.resolvedAt), icon: <Check size={14} />, tone: 'ok', text: t('actResolved'), room });
  }
  return out.sort((x, y) => y.at - x.at);
}

export default function Activity({ alerts, limit = 6 }: { alerts: Alert[]; limit?: number }) {
  const { t } = useLang();
  const age = useAge();
  const now = useNow(5000);
  const events = buildEvents(alerts, t).slice(0, limit);
  if (!events.length) return <p className="muted">{t('noActivity')}</p>;
  return (
    <ul className="feed">
      {events.map((e, i) => (
        <li key={i} className={'tone-' + e.tone}>
          <span className="feed-dot">{e.icon}</span>
          <div><b>{e.text}</b><small>{e.room} · {age(Math.max(0, Math.round((now - e.at) / 1000)))}</small></div>
        </li>
      ))}
    </ul>
  );
}
