import { CheckCircle2, AlertTriangle, Siren, Flame, WifiOff } from 'lucide-react';
import type { Status } from './types';
import { useLang, type Key } from './i18n';

export const STATUS_COLOR: Record<Status, string> = {
  safe: '#6bc9a0', warn: '#e6b25a', danger: '#e8814a', critical: '#e2647a', offline: '#7f8a99',
};
export const STATUS_KEY: Record<Status, Key> = {
  safe: 'safe', warn: 'warn', danger: 'danger', critical: 'critical', offline: 'offline',
};
export const MSG_KEY: Record<Status, Key> = {
  safe: 'msgSafe', warn: 'msgWarn', danger: 'msgDanger', critical: 'msgCritical', offline: 'msgOffline',
};
const ICON = { safe: CheckCircle2, warn: AlertTriangle, danger: Flame, critical: Siren, offline: WifiOff };

export function StatusBadge({ status, large }: { status: Status; large?: boolean }) {
  const { t } = useLang();
  const Icon = ICON[status];
  return (
    <span className={'badge' + (large ? ' badge-lg' : '')} style={{ ['--c' as string]: STATUS_COLOR[status] }}>
      <Icon size={large ? 18 : 14} aria-hidden /> {t(STATUS_KEY[status])}
    </span>
  );
}

export function SimChip() {
  const { t } = useLang();
  return <span className="chip chip-sim">{t('simulated')}</span>;
}

/** Face whose expression follows status (so meaning is not colour-only). */
export function Face({ status, size = 92 }: { status: Status; size?: number }) {
  const c = STATUS_COLOR[status];
  const mouth =
    status === 'safe' ? 'M32 60 Q46 72 60 60'
    : status === 'warn' ? 'M34 64 L58 64'
    : status === 'offline' ? 'M34 64 L58 64'
    : 'M32 68 Q46 56 60 68';
  const brow = status === 'danger' || status === 'critical';
  return (
    <svg width={size} height={size} viewBox="0 0 92 92" role="img" aria-hidden>
      <circle cx="46" cy="46" r="42" fill={c} opacity="0.16" />
      <circle cx="46" cy="46" r="42" fill="none" stroke={c} strokeWidth="3" />
      <circle cx="33" cy="40" r={status === 'critical' ? 5 : 4} fill={c} />
      <circle cx="59" cy="40" r={status === 'critical' ? 5 : 4} fill={c} />
      {brow && <path d="M24 30 L40 35 M68 30 L52 35" stroke={c} strokeWidth="3" strokeLinecap="round" />}
      <path d={mouth} stroke={c} strokeWidth="3.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** Honest status: a room that stopped reporting is shown as offline, never as "safe". */
export const displayStatus = (r: { status: Status; online: boolean }): Status => (r.online ? r.status : 'offline');

export function useAge() {
  const { t } = useLang();
  return (secs: number | null) => {
    if (secs == null) return '—';
    if (secs < 90) return `${secs}${t('agoS')}`;
    if (secs < 5400) return `${Math.round(secs / 60)}${t('agoM')}`;
    return `${Math.round(secs / 3600)}${t('agoH')}`;
  };
}

/** Backend keeps rooms.activeAlertId until the workflow's next check, so also look at the alert's own status. */
export const isLive = (a: { status: string }) => a.status !== 'ACKED' && a.status !== 'RESOLVED';
