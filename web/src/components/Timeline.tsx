import { Check, Circle, Loader2 } from 'lucide-react';
import type { Alert, Config } from '../types';
import { useLang, type Key } from '../i18n';
import { useNow } from '../hooks';

const LABEL: Key[] = ['step1', 'step2', 'step3'];

export default function Timeline({ alert, config }: { alert: Alert; config: Config }) {
  const { t } = useLang();
  const now = useNow();
  const start = new Date(alert.createdAt).getTime();
  const due = [0, config.waits.step2Sec, config.waits.step2Sec + config.waits.step3Sec].map((s) => start + s * 1000);
  const closed = alert.status === 'ACKED' || alert.status === 'RESOLVED';
  const doneCount = alert.steps.length;

  return (
    <ol className="timeline">
      {LABEL.map((k, i) => {
        const done = i < doneCount;
        const active = !done && !closed && i === doneCount;
        const secs = Math.max(0, Math.ceil((due[i] - now) / 1000));
        return (
          <li key={k} className={done ? 'is-done' : active ? 'is-active' : ''}>
            <span className="tl-dot" aria-hidden>
              {done ? <Check size={14} /> : active ? <Loader2 size={14} className="spin" /> : <Circle size={10} />}
            </span>
            <div className="tl-body">
              <strong>{t(k)}</strong>
              <small>
                {done ? t('done') : active ? `${t('waiting')} · ${t('inSec')} ${secs}s` : closed ? '—' : t('waiting')}
              </small>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
