import { Check, Circle, Loader2, MinusCircle } from 'lucide-react';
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
  // The backend also records WORKFLOW_ENDED / AUTO_RESOLVED and one entry per channel, so count by step number.
  const recs = (n: number) => alert.steps.filter((s) => s.step === n);
  const firstOpen = LABEL.findIndex((_, i) => recs(i + 1).length === 0);

  return (
    <ol className="timeline">
      {LABEL.map((k, i) => {
        const done = recs(i + 1).length > 0;
        const notSent = done && i > 0 && recs(i + 1).every((s) => s.ok !== true);
        const active = !done && !closed && i === firstOpen;
        const secs = Math.max(0, Math.ceil((due[i] - now) / 1000));
        return (
          <li key={k} className={notSent ? 'is-skipped' : done ? 'is-done' : active ? 'is-active' : ''}>
            <span className="tl-dot" aria-hidden>
              {notSent ? <MinusCircle size={14} /> : done ? <Check size={14} /> : active ? <Loader2 size={14} className="spin" /> : <Circle size={10} />}
            </span>
            <div className="tl-body">
              <strong>{t(k)}</strong>
              <small>
                {done ? (notSent ? t('notSent') : t('done')) : active ? `${t('waiting')} · ${t('inSec')} ${secs}s` : closed ? '—' : t('waiting')}
              </small>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const STAGES: { key: Key; step: number }[] = [
  { key: 'stDetect', step: 0 }, { key: 'stVoice', step: 1 }, { key: 'stFamily', step: 2 }, { key: 'stNeighbour', step: 3 }, { key: 'stSafe', step: 4 },
];

/** Horizontal incident lifecycle: detected → voice → family → neighbour → marked safe. */
export function Stepper({ alert, config }: { alert: Alert; config: Config }) {
  const { t } = useLang();
  const now = useNow();
  const start = new Date(alert.createdAt).getTime();
  const due = [0, 0, config.waits.step2Sec, config.waits.step2Sec + config.waits.step3Sec].map((s) => start + s * 1000);
  const closed = alert.status === 'ACKED' || alert.status === 'RESOLVED';
  const done = (step: number) => step === 0 || (step === 4 ? closed : alert.steps.some((s) => s.step === step));
  const notSent = (step: number) => step > 1 && step < 4 && done(step) && alert.steps.filter((s) => s.step === step).every((s) => s.ok !== true);
  const activeStep = closed ? -1 : STAGES.find((s) => s.step > 0 && s.step < 4 && !done(s.step))?.step ?? -1;
  return (
    <ol className="stepper">
      {STAGES.map(({ key, step }) => {
        const d = done(step);
        const active = step === activeStep;
        const secs = step > 0 && step < 4 ? Math.max(0, Math.ceil((due[step] - now) / 1000)) : 0;
        return (
          <li key={key} className={notSent(step) ? 'skipped' : d ? 'done' : active ? 'active' : ''}>
            <span className="st-dot">{notSent(step) ? <MinusCircle size={15} /> : d ? <Check size={15} /> : active ? <Loader2 size={15} className="spin" /> : <Circle size={9} />}</span>
            <b>{t(key)}</b>
            <small>{notSent(step) ? t('notSent') : active ? `${t('inSec')} ${secs}s` : d ? t('done') : ''}</small>
          </li>
        );
      })}
    </ol>
  );
}
