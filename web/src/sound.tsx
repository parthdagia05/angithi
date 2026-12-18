import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { useLang } from './i18n';

interface Ctx { enabled: boolean; enable: () => void; play: (audioUrl: string | null, hindiText?: string) => void }
const SoundCtx = createContext<Ctx>(null as unknown as Ctx);

/** Browsers block autoplay until a user gesture, so we unlock with one explicit tap. */
export function SoundProvider({ children }: { children: ReactNode }) {
  const { t } = useLang();
  const [enabled, setEnabled] = useState(false);
  const audio = useRef<HTMLAudioElement>(null as unknown as HTMLAudioElement);
  if (!audio.current && typeof Audio !== 'undefined') audio.current = new Audio();

  const speak = useCallback((text: string) => {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'hi-IN';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }, []);

  const play = useCallback((audioUrl: string | null, hindiText?: string) => {
    const fallback = () => speak(hindiText ?? t('hindiWarning'));
    if (!audioUrl) return fallback();
    audio.current.src = audioUrl;
    audio.current.play().catch(fallback);
  }, [speak, t]);

  const enable = useCallback(() => {
    setEnabled(true);
    // Short silent utterance inside the click handler unlocks speech and audio for later alerts.
    if ('speechSynthesis' in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(' '));
    audio.current?.play().catch(() => undefined);
  }, []);

  return <SoundCtx.Provider value={{ enabled, enable, play }}>{children}</SoundCtx.Provider>;
}
export const useSound = () => useContext(SoundCtx);
