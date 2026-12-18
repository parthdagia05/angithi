import type { Api } from './types';
import { mockApi } from './mockApi';

const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    });
  } catch {
    throw new Error('network');
  }
  if (!res.ok) throw new Error('api');
  return res.json() as Promise<T>;
}

const post = <T>(path: string, body: unknown) =>
  call<T>(path, { method: 'POST', body: JSON.stringify(body) });

const realApi: Api = {
  getConfig: () => call('/config'),
  getRooms: async () => (await call<{ rooms: never[] }>('/rooms')).rooms,
  getReadings: async (id, minutes) =>
    (await call<{ readings: never[] }>(`/rooms/${id}/readings?minutes=${minutes}`)).readings,
  postReading: (deviceId, co_ppm) => post('/readings', { deviceId, co_ppm }),
  getUploadUrl: (contentType) => post('/photo-upload-url', { contentType }),
  putPhoto: async (uploadUrl, blob) => {
    const res = await fetch(uploadUrl, { method: 'PUT', body: blob, headers: { 'Content-Type': blob.type } });
    if (!res.ok) throw new Error('upload');
  },
  analyzePhoto: (req) => post('/analyze-photo', req),
  getAlerts: async (limit) => (await call<{ alerts: never[] }>(`/alerts?limit=${limit}`)).alerts,
  ackAlert: (id, by) => post(`/alerts/${id}/ack`, { by }),
};

export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true' || !BASE;
export const api: Api = USE_MOCK ? mockApi : realApi;
