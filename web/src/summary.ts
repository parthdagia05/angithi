import { fmt, type useLang } from './i18n';
import { displayStatus } from './status';
import type { Room, Status } from './types';

const RANK: Record<Status, number> = { safe: 0, offline: 1, warn: 2, danger: 3, critical: 4 };

/** The one sentence about the whole house. A room that stopped reporting is never reported as safe. */
export function houseSummary(rooms: Room[], t: ReturnType<typeof useLang>['t']) {
  const worst = rooms.reduce<Room | null>((w, r) => (!w || RANK[displayStatus(r)] > RANK[displayStatus(w)] ? r : w), null);
  const offline = rooms.filter((r) => !r.online);
  let tone: Status = worst ? displayStatus(worst) : 'offline';
  let title: string, sub: string;
  if (!worst) { title = t('heroAllOffline'); sub = t('heroOfflineSub'); }
  else if (tone === 'critical') { title = fmt(t('heroCritical'), { room: worst.name }); sub = t('heroCriticalSub'); }
  else if (tone === 'danger') { title = fmt(t('heroDanger'), { room: worst.name }); sub = t('heroDangerSub'); }
  else if (tone === 'warn') { title = fmt(t('heroWarn'), { room: worst.name }); sub = t('heroWarnSub'); }
  else if (offline.length === rooms.length) { tone = 'offline'; title = t('heroAllOffline'); sub = t('heroOfflineSub'); }
  else if (offline.length) { tone = 'offline'; title = fmt(t('heroOffline'), { room: offline[0].name }); sub = t('heroOfflineSub'); }
  else { tone = 'safe'; title = t('heroSafe'); sub = t('heroSafeSub'); }
  return { tone, title, sub, worst };
}
