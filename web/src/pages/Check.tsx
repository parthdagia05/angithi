import { useRef, useState } from 'react';
import { Camera, Volume2, ShieldAlert, ScanSearch, Languages } from 'lucide-react';
import { api } from '../api';
import { useLang, type Key } from '../i18n';
import { useSound } from '../sound';
import type { PhotoResult } from '../types';

async function resize(file: File, maxSide = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('resize'))), 'image/jpeg', 0.85));
}

const RISK_COLOR = { low: '#6bc9a0', medium: '#e6b25a', high: '#e2647a' } as const;
const RISK_KEY: Record<string, Key> = { low: 'riskLow', medium: 'riskMedium', high: 'riskHigh' };

export default function Check() {
  const { t } = useLang();
  const sound = useSound();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [res, setRes] = useState<PhotoResult | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const last = useRef<File | null>(null);

  const run = async (file: File) => {
    last.current = file;
    setBusy(true); setError(false); setRes(null);
    setPreview(URL.createObjectURL(file));
    try {
      const blob = await resize(file);
      const { uploadUrl, key: k } = await api.getUploadUrl('image/jpeg');
      await api.putPhoto(uploadUrl, blob);
      setKey(k);
      setRes(await api.analyzePhoto({ key: k, deviceId: 'room-01', startAlert: false }));
    } catch { setError(true); } finally { setBusy(false); }
  };

  const alertFamily = async () => {
    if (!key || !window.confirm(t('confirmAlert'))) return;
    try { setRes(await api.analyzePhoto({ key, deviceId: 'room-01', startAlert: true })); } catch { setError(true); }
  };

  const unavailable = res?.reasoning === 'Automatic analysis was unavailable'; // backend's safe fallback
  const ring = res ? Math.round(res.score) : 0;
  const rc = res ? RISK_COLOR[res.risk] : '#fff';

  return (
    <div className="check">
      <section className="card">
        <h1>{t('checkTitle')}</h1>
        <p className="muted">{t('checkSub')}</p>
        <ol className="how">
          <li><Camera size={20} /><span>{t('how1')}</span></li>
          <li><ScanSearch size={20} /><span>{t('how2')}</span></li>
          <li><Languages size={20} /><span>{t('how3')}</span></li>
        </ol>
        <input ref={input} type="file" accept="image/*" hidden
          onChange={(e) => e.target.files?.[0] && run(e.target.files[0])} />
        <button className="btn btn-big" onClick={() => input.current?.click()} disabled={busy}>
          <Camera size={22} /> {t('takePhoto')}
        </button>
        <p className="note">{t('howNote')}</p>
        {preview && <img className="preview" src={preview} alt="" />}
      </section>

      {busy && (
        <section className="card skeleton" aria-busy>
          <div className="sk" style={{ width: '40%' }} /><div className="sk" /><div className="sk" style={{ width: '70%' }} />
          <p className="muted">{t('analysing')}</p>
        </section>
      )}

      {error && (
        <section className="card">
          <p>{t('errorGeneric')}</p>
          <button className="btn" onClick={() => last.current && run(last.current)}>{t('retry')}</button>
        </section>
      )}

      {res && !res.isRoom && <section className="card"><p>{t('notRoom')}</p><small className="muted">{res.reasoning}</small></section>}

      {res && res.isRoom && (
        <section className="card result" style={{ ['--c' as string]: rc }}>
          {unavailable && <p className="note">{t('aiUnavailable')}</p>}
          {!unavailable && <div className="result-top">
            <div className="ring" style={{ background: `conic-gradient(${rc} ${ring * 3.6}deg, rgba(255,255,255,.08) 0)` }}>
              <div><b>{ring}</b><small>/100</small></div>
            </div>
            <div>
              <span className="badge badge-lg" style={{ ['--c' as string]: rc }}>
                <ShieldAlert size={18} aria-hidden /> {t('risk')}: {t(RISK_KEY[res.risk])}
              </span>
              <div className="chips">{res.hazards.map((h) => <span className="chip" key={h}>{h}</span>)}</div>
            </div>
          </div>}
          <h3>{t('fixes')}</h3>
          <ul className="fixes">
            {res.fixes_hi.map((h, i) => (
              <li key={i}><span className="hi big">{h}</span><small>{res.fixes_en[i]}</small></li>
            ))}
          </ul>
          {!unavailable && <><h3>{t('reasoning')}</h3><p>{res.reasoning}</p></>}
          <button className="btn btn-ghost" onClick={() => sound.play(res.audioUrl, res.fixes_hi.join('। '))}>
            <Volume2 size={16} /> {t('playAdvice')}
          </button>
          {res.risk === 'high' && !res.alertId && (
            <button className="btn btn-danger" onClick={alertFamily}>{t('alertFamily')}</button>
          )}
          <p className="note">{res.disclaimer}</p>
        </section>
      )}
    </div>
  );
}
