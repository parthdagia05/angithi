import { useEffect, useRef } from 'react';
import { Siren, Volume2, BellRing } from 'lucide-react';
import type { Alert, Config } from '../types';
import { useLang } from '../i18n';
import { useSound } from '../sound';
import { api } from '../api';

export default function AlertBanner({ alert, onAck }: { alert: Alert; config?: Config; onAck: () => void }) {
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
    <section className="banner" role="alert">
      <div className="banner-main">
        <Siren size={30} aria-hidden className="pulse-icon" />
        <div>
          <strong>{t('alertTitle')} · {alert.roomName}</strong>
          <p>{t('alertText')} · {alert.peakCoPpm == null ? t('viaPhoto') : `${t('peak')} ${Math.round(alert.peakCoPpm)} ${t('ppm')}`}</p>
          <p className="hi">{t('hindiWarning')}</p>
        </div>
      </div>
      <div className="banner-actions">
        {!sound.enabled ? (
          <button className="btn btn-ghost" onClick={sound.enable}><BellRing size={16} /> {t('enableSound')}</button>
        ) : (
          <button className="btn btn-ghost" onClick={() => sound.play(alert.audioUrl)}><Volume2 size={16} /> {t('playHindi')}</button>
        )}
        <button className="btn btn-safe" onClick={ack}>{t('imSafe')}</button>
      </div>
    </section>
  );
}
