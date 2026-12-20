import { useRef, useState, type DragEvent } from 'react';
import { Camera, Volume2, ShieldAlert, ScanSearch, Languages, ImagePlus, ShieldCheck, Sparkles, ScanLine } from 'lucide-react';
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
  const cam = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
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

  const onDrop = (e: DragEvent) => {
    e.preventDefault(); setOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f && f.type.startsWith('image/')) run(f);
  };

  const unavailable = res?.reasoning === 'Automatic analysis was unavailable'; // backend's safe fallback
  const ring = res ? Math.round(res.score) : 0;
  const rc = res ? RISK_COLOR[res.risk] : '#fff';

  const steps = [
    { icon: Camera, n: t('how1') },
    { icon: ScanSearch, n: t('how2') },
    { icon: Languages, n: t('how3') },
  ];
  return (
    <div className="check">
      <header className="check-head">
        <span className="eyebrow"><Sparkles size={14} aria-hidden /> {t('checkEyebrow')}</span>
        <h1>{t('checkTitle')}</h1>
        <p>{t('checkSub')}</p>
      </header>

      <div className="check-grid">
        <div className="check-col">
          <section className={'drop' + (over ? ' over' : '')}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
            <input ref={input} type="file" accept="image/*" hidden
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(f); }} />
            <input ref={cam} type="file" accept="image/*" capture="environment" hidden
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(f); }} />
            {preview ? (
              <>
                <div className={'shot' + (busy ? ' scan' : '')}>
                  <img src={preview} alt="" />
                  {busy && <span className="shot-tag"><ScanLine size={16} aria-hidden /> {t('scanning')}</span>}
                </div>
                <button className="btn btn-ghost redo" onClick={() => input.current?.click()} disabled={busy}>
                  <ImagePlus size={18} /> {t('another')}
                </button>
              </>
            ) : (
              <div className="drop-zone">
                <div className="drop-ic"><Camera size={38} aria-hidden /></div>
                <strong>{t('takePhoto')}</strong>
                <span className="muted">{t('dropHint')}</span>
                <div className="drop-btns">
                  <button className="btn" onClick={() => cam.current?.click()} disabled={busy}><Camera size={20} /> {t('camBtn')}</button>
                  <button className="btn btn-ghost" onClick={() => input.current?.click()} disabled={busy}><ImagePlus size={20} /> {t('uploadBtn')}</button>
                </div>
              </div>
            )}
          </section>
          <div className="safe-note"><ShieldCheck size={20} aria-hidden /><span>{t('howNote')}</span></div>
        </div>

        <div className="check-col">
          {!res && !busy && !error && (
            <section className="card">
              <h2>{t('stepsTitle')}</h2>
              <ol className="steps">
                {steps.map(({ icon: Icon, n }, i) => (
                  <li key={i}><span className="st-ic"><Icon size={22} aria-hidden /></span><div><small>0{i + 1}</small>{n}</div></li>
                ))}
              </ol>
            </section>
          )}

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
              <button className="btn btn-play" onClick={() => sound.play(res.audioUrl, res.fixes_hi.join('। '))}>
                <Volume2 size={18} /> {t('playAdvice')}
              </button>
              {res.risk === 'high' && !res.alertId && (
                <button className="btn btn-danger" onClick={alertFamily}>{t('alertFamily')}</button>
              )}
              <p className="note">{res.disclaimer}</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
