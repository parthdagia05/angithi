// Copied from docs/03-contract.md (API / app JSON is camelCase; reading fields keep sensor snake_case).
export type Status = 'safe' | 'warn' | 'danger' | 'critical' | 'offline';

export interface Config {
  thresholds: { warn: number; danger: number; critical: number };
  demoMode: boolean;
  waits: { step2Sec: number; step3Sec: number };
  offlineAfterSec: number;
  notifyEnabled: boolean;
}

export interface Room {
  deviceId: string;
  name: string;
  status: Status;
  co_ppm: number | null;
  temp_c: number | null;
  humidity: number | null;
  lastTs: number | null;
  online: boolean;
  source: 'sensor' | 'simulator';
  activeAlertId: string | null;
}

export interface Reading {
  ts: number;
  co_ppm: number;
  temp_c?: number | null;
  source: 'sensor' | 'simulator';
}

export type AlertStatus =
  | 'OPEN'
  | 'STEP1_SPOKEN'
  | 'STEP2_FAMILY_NOTIFIED'
  | 'STEP3_EMERGENCY_NOTIFIED'
  | 'ACKED'
  | 'RESOLVED';

export interface AlertStep {
  step: number;
  action: string;
  at: string;
  channel?: string;
  to?: string;
  ok?: boolean;
  note?: string;
  error?: string;
}

export interface Alert {
  alertId: string;
  deviceId: string;
  roomName: string;
  trigger: 'sensor' | 'photo';
  peakCoPpm: number | null; // null for photo-triggered alerts (no sensor reading exists)
  status: AlertStatus;
  createdAt: string;
  audioUrl: string | null;
  steps: AlertStep[];
  ackedAt: string | null;
  ackedBy: string | null;
  resolvedAt: string | null;
}

export interface PhotoResult {
  isRoom: boolean;
  risk: 'low' | 'medium' | 'high';
  score: number;
  hazards: string[];
  fixes_hi: string[];
  fixes_en: string[];
  reasoning: string;
  audioUrl: string | null;
  alertId: string | null;
  disclaimer: string;
}

export interface Api {
  getConfig(): Promise<Config>;
  getRooms(): Promise<Room[]>;
  getReadings(deviceId: string, minutes: number): Promise<Reading[]>;
  postReading(deviceId: string, coPpm: number): Promise<{ status: Status; alertId: string | null }>;
  getUploadUrl(contentType: string): Promise<{ uploadUrl: string; key: string }>;
  putPhoto(uploadUrl: string, blob: Blob): Promise<void>;
  analyzePhoto(req: { key: string; deviceId: string; startAlert: boolean }): Promise<PhotoResult>;
  getAlerts(limit: number): Promise<Alert[]>;
  ackAlert(alertId: string, by: string): Promise<Alert>;
}
