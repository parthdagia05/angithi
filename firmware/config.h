#pragma once
// ============================================================
// Angithi firmware configuration (no secrets in this file).
// Contract reference: docs/03-contract.md (v1.0)
// ============================================================
#include <time.h>

// ---------- Hardware pins (unchanged) ----------
#define POT_PIN     34   // ADC1 pin: safe to use with Wi-Fi on
#define DHT_PIN     4
#define DHT_TYPE    DHT22
#define BUZZER_PIN  18
#define LED_PIN     2

// ---------- Device identity (contract section 1) ----------
#define DEVICE_ID     "room-01"      // must equal the IoT Thing name later
#define FW_VERSION    "1.0.0"
#define SOURCE_LABEL  "simulator"    // always "simulator": no real CO sensor exists

// ---------- CO thresholds in ppm (contract section 0) ----------
#define WARNING_THRESHOLD   35
#define DANGER_THRESHOLD    100
#define CRITICAL_THRESHOLD  200

// ---------- Simulated CO range from the potentiometer ----------
#define ADC_MAX     4095
#define CO_SIM_MAX  250

// ---------- Timing (all non-blocking, millis based) ----------
#define SENSOR_INTERVAL_MS     1000UL   // sensor read + status update
#define TELEMETRY_INTERVAL_MS  5000UL   // telemetry payload (contract: every 5 s)
#define DANGER_BLINK_MS        250UL
#define CRITICAL_BLINK_MS      100UL

// ---------- Buzzer ----------
// 1 = drive the buzzer with a tone (needed for Wokwi's buzzer part to make sound).
// 0 = plain digitalWrite (an "active" buzzer module that beeps on HIGH).
#define BUZZER_USE_TONE      1
#define BUZZER_TONE_HZ       2000
#define BUZZER_LEDC_CHANNEL  0          // only used on arduino-esp32 core 2.x

// ---------- DHT22 plausibility limits ----------
#define DHT_TEMP_MIN_C   (-40.0f)
#define DHT_TEMP_MAX_C   80.0f
#define DHT_HUM_MIN      0.0f
#define DHT_HUM_MAX      100.0f

// ---------- Payload limits ----------
#define TELEMETRY_BUF_SIZE   256    // our buffer
#define CONTRACT_MAX_PAYLOAD 512    // contract: payload must be <= 512 bytes

// ---------- Wi-Fi (Wokwi virtual access point) ----------
// Real hardware: define WIFI_SSID_VALUE / WIFI_PASSWORD_VALUE in secrets.h (git-ignored).
// Not defined -> Wokwi virtual access point.
#ifndef WIFI_SSID_VALUE
  #define WIFI_SSID_VALUE "Wokwi-GUEST"
  #define WIFI_PASSWORD_VALUE ""
#endif
static const char* const WIFI_SSID = WIFI_SSID_VALUE;
static const char* const WIFI_PASSWORD = WIFI_PASSWORD_VALUE;
static const int WIFI_CHANNEL = 6;   // used on odd attempts only; even attempts scan all channels

static const unsigned long WIFI_ATTEMPT_TIMEOUT = 20000;
static const unsigned long WIFI_BACKOFF_START = 2000;
static const unsigned long WIFI_BACKOFF_MAX = 30000;

// ---------- NTP ----------
static const char* const NTP_SERVER_1 = "pool.ntp.org";
static const char* const NTP_SERVER_2 = "time.google.com";
static const char* const NTP_SERVER_3 = "time.cloudflare.com";

static const time_t MIN_VALID_TIME = 1700000000;   // anything lower = clock not set

static const unsigned long NTP_ATTEMPT_TIMEOUT = 15000;
static const unsigned long NTP_RETRY_DELAY = 10000;

// ---------- MQTT over TLS (Phase B) ----------
// Topic is angithi/<DEVICE_ID>/telemetry (contract section 1); built in sketch.ino.
#define MQTT_KEEPALIVE_S          30
#define MQTT_SOCKET_TIMEOUT_S     5      // PubSubClient read/write timeout
#define MQTT_TLS_HANDSHAKE_S      25     // WiFiClientSecure handshake timeout (bounded). Emulated crypto in Wokwi is slow.
#define MQTT_BUFFER_BYTES         512    // contract: payload <= 512 bytes
#define MQTT_TASK_STACK           10240  // bytes; TLS handshake needs a large stack
// Priority 0 == the FreeRTOS IDLE priority. The mbedTLS handshake is long CPU-bound crypto that does not
// yield. At priority 1 it always pre-empted IDLE0, so IDLE0 never fed the task watchdog (5 s) and the chip
// rebooted. At priority 0 it time-slices with IDLE0 (and Wi-Fi/lwIP tasks, priority >= 18, still pre-empt it).
// The task watchdog stays ON and is not fed manually. Do not raise this above 0.
#define MQTT_TASK_PRIORITY        0
#define MQTT_TASK_CORE            0      // Arduino loop() runs on core 1, so the alarm is isolated
static const unsigned long MQTT_BACKOFF_START = 2000;
static const unsigned long MQTT_BACKOFF_MAX   = 60000;
