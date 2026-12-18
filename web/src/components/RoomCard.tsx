import { useLang } from '../i18n';
import type { Reading, Room } from '../types';
import { STATUS_COLOR, StatusBadge, displayStatus, useAge } from '../status';
import Spark from './Spark';

export default function RoomCard({ room, readings, selected, onSelect, now }: {
  room: Room; readings: Reading[]; selected: boolean; onSelect: () => void; now: number;
}) {
  const { t } = useLang();
  const age = useAge();
  const status = displayStatus(room);
  const color = STATUS_COLOR[status];
  const ago = room.lastTs ? Math.max(0, Math.round(now / 1000 - room.lastTs)) : null;
  const offline = status === 'offline';
  return (
    <button className={'room' + (selected ? ' on' : '') + (room.activeAlertId ? ' alerting' : '')} style={{ ['--c' as string]: color }}
      onClick={onSelect} aria-pressed={selected}>
      <div className="room-top">
        <strong>{room.name}</strong>
        <StatusBadge status={status} />
      </div>
      <div className="room-mid">
        <div className={'room-ppm' + (offline ? ' stale' : '')}>
          {room.co_ppm == null ? '—' : Math.round(room.co_ppm)}<small>{t('ppm')}</small>
        </div>
        <Spark points={readings} color={color} muted={offline} />
      </div>
      <div className="room-foot">
        <span className={'src ' + (room.source === 'simulator' ? 'sim' : 'real')}>
          {room.source === 'simulator' ? t('simulated') : t('sensorChip')}
        </span>
        <span className="seen"><i className={'dot' + (room.online ? ' on' : '')} />{room.online ? age(ago) : `${t('lastSeen')} ${age(ago)}`}</span>
      </div>
    </button>
  );
}
