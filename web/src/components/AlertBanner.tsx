import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Siren, Volume2, BellRing, ShieldCheck, ArrowRight } from 'lucide-react';
import type { Alert, Config } from '../types';
import { useLang } from '../i18n';
import { useSound } from '../sound';
import { api } from '../api';
import { Stepper } from './Timeline';

/** The incident card: what is happening, how far the escalation has got, and the one button that stops it. */
export default function AlertBanner({ alert, config, onAck, compact }: { alert: Alert; config?: Config; onAck: () => void; compact?: boolean }) {
  const { t } = useLang();
  const sound = useSound();
  const played = useRef<string | null>(null);

  // Auto-play the Hindi warning once per alert (needs the sound to be unlocked first).
  useEffect(() => {
    if (sound.enabled && played.current !== alert.alertId) {
      played.current = alert.alertId;
      sound.play(alert.audioUrl);
    }
  }, [sound, alert]);

  const ack = async () => {
    const by = localStorage.getItem('ackName') || 'Dashboard';
    await api.ackAlert(alert.alertId, by);
    onAck();
  };

  return (
    <section className={'incident' + (compact ? ' compact' : '')} role="alert">
      <div className="incident-head">
        <div className="incident-title">
          <Siren size={28} aria-hidden className="pulse-icon" />
          <div>
            <small>{t('incidentTitle')}</small>
            <strong>{alert.roomName}</strong>
            <span>{alert.peakCoPpm == null ? t('viaPhoto') : `${t('alertText')} · ${t('peak')} ${Math.round(alert.peakCoPpm)} ${t('ppm')}`}</span>
          </div>
        </div>
        <div className="banner-actions">
          {!sound.enabled ? (
            <button className="btn btn-ghost" onClick={sound.enable}><BellRing size={16} /> {t('enableSound')}</button>
          ) : (
            <button className="btn btn-ghost" onClick={() => sound.play(alert.audioUrl, t('hindiWarning'))}><Volume2 size={16} /> {t('playHindi')}</button>
          )}
          <button className="btn btn-safe" onClick={ack}><ShieldCheck size={17} /> {t('imSafe')}</button>
        </div>
      </div>
      {compact
        ? <Link className="incident-more" to={`/family?alert=${encodeURIComponent(alert.alertId)}`}>{t('incidentDetails')} <ArrowRight size={14} aria-hidden /></Link>
        : config && <Stepper alert={alert} config={config} />}
      <p className="hi incident-hi">{t('hindiWarning')}</p>
    </section>
  );
}
