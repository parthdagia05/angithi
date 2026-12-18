// Mock backend: same interface as the real API, fixtures follow docs/03-contract.md.
// Everything created here is simulated and flagged source:"simulator".
import type { Alert, Api, Config, PhotoResult, Reading, Room, Status } from './types';

const config: Config = {
  thresholds: { warn: 35, danger: 100, critical: 200 },
  demoMode: true,
  waits: { step2Sec: 15, step3Sec: 15 },
  offlineAfterSec: 60,
  notifyEnabled: false,
};

const now = () => Math.floor(Date.now() / 1000);
const statusOf = (ppm: number): Status =>
  ppm >= config.thresholds.critical ? 'critical'
  : ppm >= config.thresholds.danger ? 'danger'
  : ppm >= config.thresholds.warn ? 'warn' : 'safe';

interface MockRoom { deviceId: string; name: string; target: number; series: Reading[]; temp: number; hum: number; activeAlertId: string | null }
const rooms: MockRoom[] = [
  { deviceId: 'room-01', name: 'Bedroom', target: 12, series: [], temp: 9.5, hum: 61, activeAlertId: null },
  { deviceId: 'room-02', name: 'Living room', target: 8, series: [], temp: 12.1, hum: 55, activeAlertId: null },
  { deviceId: 'room-03', name: 'Kitchen', target: 22, series: [], temp: 15.4, hum: 48, activeAlertId: null },
];
const alerts: Alert[] = [];
const created = new Map<string, number>(); // alertId -> unix seconds

const noise = (n: number) => (Math.random() - 0.5) * n;
function point(r: MockRoom, ts: number) {
  const last = r.series[r.series.length - 1]?.co_ppm ?? r.target;
  const next = Math.max(0, last + (r.target - last) * 0.35 + noise(3));
  r.series.push({ ts, co_ppm: Math.round(next * 10) / 10, temp_c: r.temp, source: 'simulator' });
  if (r.series.length > 400) r.series.shift();
}
// Backfill 15 minutes.
const t0 = now();
for (const r of rooms) for (let i = 180; i > 0; i--) point(r, t0 - i * 5);

const iso = (s: number) => new Date(s * 1000).toISOString();

function tick() {
  const ts = now();
  for (const r of rooms) {
    point(r, ts);
    const ppm = r.series[r.series.length - 1].co_ppm;
    const a = alerts.find((x) => x.alertId === r.activeAlertId);
    if (!a && ppm >= config.thresholds.danger) {
      const id = 'MOCK' + ts;
      created.set(id, ts);
      alerts.unshift({
        alertId: id, deviceId: r.deviceId, roomName: r.name, trigger: 'sensor', peakCoPpm: ppm,
        status: 'STEP1_SPOKEN', createdAt: iso(ts), audioUrl: null, ackedAt: null, ackedBy: null, resolvedAt: null,
        steps: [{ step: 1, action: 'HINDI_WARNING_SPOKEN', at: iso(ts) }],
      });
      r.activeAlertId = id;
    } else if (a) {
      a.peakCoPpm = Math.max(a.peakCoPpm ?? 0, ppm);
      const age = ts - created.get(a.alertId)!;
      if (ppm < config.thresholds.warn) {
        a.status = 'RESOLVED'; a.resolvedAt = iso(ts); r.activeAlertId = null;
      } else if (a.status === 'STEP1_SPOKEN' && age >= config.waits.step2Sec) {
        a.status = 'STEP2_FAMILY_NOTIFIED';
        a.steps.push({ step: 2, action: 'FAMILY_NOTIFIED', channel: 'telegram', to: '+91*****1234', at: iso(ts), ok: true });
      } else if (a.status === 'STEP2_FAMILY_NOTIFIED' && age >= config.waits.step2Sec + config.waits.step3Sec) {
        a.status = 'STEP3_EMERGENCY_NOTIFIED';
        a.steps.push({ step: 3, action: 'EMERGENCY_NOTIFIED', channel: 'telegram', to: '+91*****5678', at: iso(ts), ok: true });
      }
    }
  }
}
setInterval(tick, 3000);

const delay = <T>(v: T, ms = 150) => new Promise<T>((res) => setTimeout(() => res(v), ms));

export const mockApi: Api = {
  getConfig: () => delay(config),
  getRooms: () => delay(rooms.map<Room>((r) => {
    const last = r.series[r.series.length - 1];
    return {
      deviceId: r.deviceId, name: r.name, status: statusOf(last.co_ppm), co_ppm: last.co_ppm,
      temp_c: r.temp, humidity: r.hum, lastTs: last.ts, online: true, source: 'simulator',
      activeAlertId: r.activeAlertId,
    };
  })),
  getReadings: (id, minutes) => {
    const from = now() - minutes * 60;
    return delay(rooms.find((r) => r.deviceId === id)?.series.filter((p) => p.ts >= from) ?? []);
  },
  postReading: (deviceId, ppm) => {
    const r = rooms.find((x) => x.deviceId === deviceId);
    if (!r) return Promise.reject(new Error('api'));
    r.target = ppm;
    r.series.push({ ts: now(), co_ppm: ppm, temp_c: r.temp, source: 'simulator' });
    return delay({ status: statusOf(ppm), alertId: r.activeAlertId });
  },
  getUploadUrl: () => delay({ uploadUrl: 'mock://upload', key: 'photos/mock.jpg' }),
  putPhoto: () => delay(undefined, 400),
  analyzePhoto: () => delay<PhotoResult>({
    isRoom: true, risk: 'high', score: 82,
    hazards: ['coal angithi', 'sealed window', 'small room'],
    fixes_hi: ['खिड़की थोड़ी खोलें', 'अंगीठी कमरे के बाहर रखें'],
    fixes_en: ['Open a window slightly', 'Keep the angithi outside the room'],
    reasoning: 'A coal angithi is burning in a small room with the window shut. (Mock result.)',
    audioUrl: null, alertId: null,
    disclaimer: 'This is a visual risk-factor check. It does not measure carbon monoxide.',
  }, 1800),
  getAlerts: (limit) => delay(alerts.slice(0, limit)),
  ackAlert: async (id, by) => {
    const a = alerts.find((x) => x.alertId === id);
    if (!a) throw new Error('api');
    a.status = 'ACKED'; a.ackedBy = by; a.ackedAt = iso(now());
    const r = rooms.find((x) => x.deviceId === a.deviceId);
    if (r) { r.activeAlertId = null; r.target = 10; r.series.push({ ts: now(), co_ppm: 10, temp_c: r.temp, source: 'simulator' }); }
    return a;
  },
};
