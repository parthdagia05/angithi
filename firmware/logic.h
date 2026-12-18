#pragma once
// ============================================================
// Angithi pure logic: NO Arduino/ESP32 dependencies on purpose.
// The exact same file is compiled on a PC for testing.
// ============================================================
#include <stdint.h>
#include <stddef.h>
#include <stdio.h>
#include <string.h>
#include <math.h>

// ---------- CO level ----------
enum CoLevel : uint8_t { LEVEL_SAFE = 0, LEVEL_WARNING, LEVEL_DANGER, LEVEL_CRITICAL };

inline CoLevel classifyCo(int co, int warnTh, int dangerTh, int criticalTh) {
  if (co < warnTh) return LEVEL_SAFE;
  if (co < dangerTh) return LEVEL_WARNING;
  if (co < criticalTh) return LEVEL_DANGER;
  return LEVEL_CRITICAL;
}

inline const char* levelName(CoLevel l) {
  switch (l) {
    case LEVEL_SAFE:     return "SAFE";
    case LEVEL_WARNING:  return "WARNING";
    case LEVEL_DANGER:   return "DANGER";
    default:             return "CRITICAL";
  }
}

// ---------- Timer helper (safe when millis() wraps around after ~49 days) ----------
inline bool intervalElapsed(uint32_t now, uint32_t previous, uint32_t interval) {
  return (uint32_t)(now - previous) >= interval;
}

// ---------- Alarm state machine ----------
// WARNING            : LED on (solid), buzzer silent.
// DANGER / CRITICAL  : LED and buzzer pulse together (250 ms / 100 ms), starting ON immediately.
// SAFE               : everything off.
struct AlarmState {
  bool led = false;
  bool buzzer = false;
  uint32_t lastToggle = 0;
  CoLevel lastLevel = LEVEL_SAFE;
  bool initialised = false;
};

inline void alarmUpdate(AlarmState& s, CoLevel level, uint32_t now,
                        uint32_t dangerBlinkMs, uint32_t criticalBlinkMs) {
  if (!s.initialised || level != s.lastLevel) {          // level changed: restart the pattern
    s.initialised = true;
    s.lastLevel = level;
    s.lastToggle = now;
    s.led = false;
    s.buzzer = false;
    if (level == LEVEL_DANGER || level == LEVEL_CRITICAL) {
      s.led = true;                                      // start with an audible/visible pulse
      s.buzzer = true;
    }
  }

  switch (level) {
    case LEVEL_SAFE:
      s.led = false;
      s.buzzer = false;
      break;
    case LEVEL_WARNING:
      s.led = true;          // LED indication only
      s.buzzer = false;      // never the buzzer in WARNING
      break;
    case LEVEL_DANGER:
    case LEVEL_CRITICAL: {
      uint32_t interval = (level == LEVEL_DANGER) ? dangerBlinkMs : criticalBlinkMs;
      if (intervalElapsed(now, s.lastToggle, interval)) {
        s.lastToggle = now;
        s.led = !s.led;
        s.buzzer = !s.buzzer;
      }
      break;
    }
  }
}

// ---------- DHT validity (invalid values are OMITTED from the payload, never sent) ----------
inline bool dhtTempValid(float t, float minC, float maxC) {
  return !isnan(t) && t >= minC && t <= maxC;
}
inline bool dhtHumidityValid(float h, float minH, float maxH) {
  return !isnan(h) && h >= minH && h <= maxH;
}

// ---------- Telemetry payload (contract section 1) ----------
// Field order: deviceId, ts, co_ppm, [temp_c], [humidity], fw, source
// co_ppm / temp_c / humidity are printed with exactly ONE decimal place.
// ts = 0 means "clock not synced" (contract allows it; backend stamps receive time).
// Returns the payload length, or 0 if it does not fit / co_ppm is invalid.
inline size_t buildTelemetryPayload(char* buf, size_t cap,
                                    const char* deviceId, uint32_t ts, float coPpm,
                                    float tempC, bool tempOk,
                                    float humidity, bool humOk,
                                    const char* fw, const char* source) {
  if (buf == nullptr || cap == 0) return 0;
  if (isnan(coPpm) || coPpm < 0.0f) return 0;            // contract: co_ppm >= 0

  size_t pos = 0;
  int n;

  n = snprintf(buf + pos, cap - pos, "{\"deviceId\":\"%s\",\"ts\":%lu,\"co_ppm\":%.1f",
               deviceId, (unsigned long)ts, (double)coPpm);
  if (n < 0 || (size_t)n >= cap - pos) { buf[0] = '\0'; return 0; }
  pos += (size_t)n;

  if (tempOk) {
    n = snprintf(buf + pos, cap - pos, ",\"temp_c\":%.1f", (double)tempC);
    if (n < 0 || (size_t)n >= cap - pos) { buf[0] = '\0'; return 0; }
    pos += (size_t)n;
  }
  if (humOk) {
    n = snprintf(buf + pos, cap - pos, ",\"humidity\":%.1f", (double)humidity);
    if (n < 0 || (size_t)n >= cap - pos) { buf[0] = '\0'; return 0; }
    pos += (size_t)n;
  }

  n = snprintf(buf + pos, cap - pos, ",\"fw\":\"%s\",\"source\":\"%s\"}", fw, source);
  if (n < 0 || (size_t)n >= cap - pos) { buf[0] = '\0'; return 0; }
  pos += (size_t)n;

  return pos;
}

// ---------- Self-check helper: is "co_ppm" printed with exactly one decimal? ----------
inline bool coPpmHasOneDecimal(const char* json) {
  const char* key = "\"co_ppm\":";
  const char* p = strstr(json, key);
  if (!p) return false;
  p += strlen(key);
  int intDigits = 0;
  while (*p >= '0' && *p <= '9') { p++; intDigits++; }
  if (intDigits == 0 || *p != '.') return false;
  p++;
  if (!(*p >= '0' && *p <= '9')) return false;
  p++;
  return (*p == ',' || *p == '}');                        // exactly one digit after the dot
}
