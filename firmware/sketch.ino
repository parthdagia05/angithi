#include "DHT.h"
#include <ArduinoJson.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <math.h>
#include <time.h>

#include "config.h"   // pins, thresholds, timings, Wi-Fi/NTP settings (no secrets)
#include "logic.h"    // pure logic: status levels, alarm, payload, timers

// Credentials: use the real secrets.h if it exists, otherwise the placeholder file,
// so the firmware always compiles without real AWS credentials.
#if __has_include("secrets.h")
  #include "secrets.h"
#else
  #include "secrets.example.h"
#endif

// arduino-esp32 core 3.x changed the LEDC (tone) API. Detect the core version.
#ifndef ESP_ARDUINO_VERSION_MAJOR
  #define ESP_ARDUINO_VERSION_MAJOR 2
#endif

DHT dht(DHT_PIN, DHT_TYPE);

unsigned long previousSensorMillis = 0;
unsigned long previousTelemetryMillis = 0;

int co = 0;
float temperature = NAN;
float humidity = NAN;

CoLevel level = LEVEL_SAFE;
String status = "SAFE";

AlarmState alarmState;

volatile bool timeSynced = false;   // read by mqttTask (TLS needs a valid clock)
bool sensorsReady = false;          // true after the first sensor read

// Telemetry bookkeeping (Phase A prints the payload; Phase B will publish it)
char telemetryBuf[TELEMETRY_BUF_SIZE];
unsigned long telemetryCount = 0;
unsigned long lastTelemetryAt = 0;

// ---------- MQTT state (Phase B) ----------
// All MQTT/TLS work runs in its own FreeRTOS task (core 0). loop() (core 1) only drops the
// newest payload into a 1-slot queue, so a slow TLS handshake can never delay the alarm.
WiFiClientSecure tlsClient;
PubSubClient mqtt(tlsClient);          // used ONLY from mqttTask
char mqttTopic[48];

struct MqttMsg {
  char buf[TELEMETRY_BUF_SIZE];
  uint16_t len;
};
QueueHandle_t mqttQueue = nullptr;     // length 1, xQueueOverwrite = always the latest reading
bool mqttEnabled = false;              // task started (real credentials present)
volatile bool mqttConnectedFlag = false;
volatile unsigned long mqttPublishOk = 0;
volatile unsigned long mqttPublishFail = 0;

// ---------- Wi-Fi / NTP state (unchanged from the working version) ----------
bool wifiAttemptActive = false;
bool wifiWasConnected = false;

unsigned long wifiAttemptStart = 0;
unsigned long wifiNextAttempt = 0;
unsigned long wifiBackoff = WIFI_BACKOFF_START;

int wifiAttemptCount = 0;

bool scanStarted = false;
bool scanReported = false;

bool ntpStarted = false;
unsigned long ntpStart = 0;
unsigned long ntpNextTry = 0;

// Wi-Fi disconnect event
void onWiFiEvent(arduino_event_id_t event,
                 arduino_event_info_t info) {

  if (event == ARDUINO_EVENT_WIFI_STA_DISCONNECTED) {
    Serial.printf(
      "[WiFi] Disconnect reason code: %d\n",
      (int)info.wifi_sta_disconnected.reason
    );
  }
}

// Convert Wi-Fi status into readable text
const char* wifiStatusName(wl_status_t s) {
  switch (s) {
    case WL_IDLE_STATUS:
      return "IDLE";

    case WL_NO_SSID_AVAIL:
      return "NO_SSID_AVAIL";

    case WL_SCAN_COMPLETED:
      return "SCAN_COMPLETED";

    case WL_CONNECTED:
      return "CONNECTED";

    case WL_CONNECT_FAILED:
      return "CONNECT_FAILED";

    case WL_CONNECTION_LOST:
      return "CONNECTION_LOST";

    case WL_DISCONNECTED:
      return "DISCONNECTED";

    default:
      return "UNKNOWN";
  }
}

// Report available Wi-Fi networks
void reportScanIfDone() {
  if (scanReported || !scanStarted) return;

  int n = WiFi.scanComplete();

  if (n == WIFI_SCAN_RUNNING) return;

  scanReported = true;

  if (n < 0) {
    Serial.println("[WiFi] Scan failed");
    return;
  }

  Serial.printf("[WiFi] Found %d network(s):\n", n);

  for (int i = 0; i < n; i++) {
    Serial.printf(
      "   %s (channel %d, RSSI %d)\n",
      WiFi.SSID(i).c_str(),
      WiFi.channel(i),
      WiFi.RSSI(i)
    );
  }

  WiFi.scanDelete();
}

// Non-blocking Wi-Fi connection and retry
void updateWiFi(unsigned long now) {
  wl_status_t st = WiFi.status();

  if (st == WL_CONNECTED) {
    if (!wifiWasConnected) {
      wifiWasConnected = true;
      wifiAttemptActive = false;
      wifiBackoff = WIFI_BACKOFF_START;

      Serial.println("\n[WiFi] Connected!");

      Serial.print("[WiFi] IP Address: ");
      Serial.println(WiFi.localIP());
    }

    return;
  }

  if (wifiWasConnected) {
    wifiWasConnected = false;
    ntpStarted = false;
    wifiNextAttempt = now;

    Serial.println("\n[WiFi] Connection lost. Retrying...");
  }

  reportScanIfDone();

  if (!wifiAttemptActive) {
    if (now < wifiNextAttempt) return;

    wifiAttemptCount++;
    wifiAttemptActive = true;
    wifiAttemptStart = now;

    WiFi.disconnect();

    if (wifiAttemptCount % 2 == 1) {
      Serial.printf(
        "\n[WiFi] Attempt %d: connecting to %s on channel %d\n",
        wifiAttemptCount,
        WIFI_SSID,
        WIFI_CHANNEL
      );

      WiFi.begin(WIFI_SSID, WIFI_PASSWORD, WIFI_CHANNEL);
    }
    else {
      Serial.printf(
        "\n[WiFi] Attempt %d: connecting to %s (auto channel)\n",
        wifiAttemptCount,
        WIFI_SSID
      );

      WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    }

    return;
  }

  if (now - wifiAttemptStart >= WIFI_ATTEMPT_TIMEOUT) {
    wifiAttemptActive = false;

    Serial.printf(
      "[WiFi] Attempt %d timed out. Status: %d = %s\n",
      wifiAttemptCount,
      (int)st,
      wifiStatusName(st)
    );

    if (!scanStarted) {
      scanStarted = true;
      WiFi.scanNetworks(true);
    }

    wifiNextAttempt = now + wifiBackoff;

    wifiBackoff = min(
      wifiBackoff * 2,
      WIFI_BACKOFF_MAX
    );
  }
}

// Non-blocking NTP synchronization
void updateNTP(unsigned long now) {
  if (timeSynced) return;

  if (WiFi.status() != WL_CONNECTED) return;

  if (!ntpStarted) {
    if (now < ntpNextTry) return;

    Serial.println("\n[NTP] Starting time synchronization...");

    configTime(
      0, 0,
      NTP_SERVER_1,
      NTP_SERVER_2,
      NTP_SERVER_3
    );

    ntpStarted = true;
    ntpStart = now;

    return;
  }

  time_t t = time(nullptr);

  if (t >= MIN_VALID_TIME) {
    timeSynced = true;

    Serial.print("[NTP] Time synchronized. Unix timestamp: ");
    Serial.println((long)t);

    return;
  }

  if (now - ntpStart >= NTP_ATTEMPT_TIMEOUT) {
    Serial.println("[NTP] No response yet. Will retry.");

    ntpStarted = false;
    ntpNextTry = now + NTP_RETRY_DELAY;
  }
}

// ---------- Buzzer / LED hardware outputs ----------
void buzzerHardware(bool on) {
#if BUZZER_USE_TONE
  #if ESP_ARDUINO_VERSION_MAJOR >= 3
    ledcWriteTone(BUZZER_PIN, on ? BUZZER_TONE_HZ : 0);
  #else
    ledcWriteTone(BUZZER_LEDC_CHANNEL, on ? BUZZER_TONE_HZ : 0);
  #endif
#else
  digitalWrite(BUZZER_PIN, on ? HIGH : LOW);
#endif
}

void setupBuzzer() {
#if BUZZER_USE_TONE
  #if ESP_ARDUINO_VERSION_MAJOR >= 3
    ledcAttach(BUZZER_PIN, BUZZER_TONE_HZ, 8);
  #else
    ledcSetup(BUZZER_LEDC_CHANNEL, BUZZER_TONE_HZ, 8);
    ledcAttachPin(BUZZER_PIN, BUZZER_LEDC_CHANNEL);
  #endif
#else
  pinMode(BUZZER_PIN, OUTPUT);
#endif
  buzzerHardware(false);
}

void setup() {
  Serial.begin(115200);

  dht.begin();

  setupBuzzer();
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  Serial.println("================================");
  Serial.println("       ANGITHI SYSTEM");
  Serial.println("================================");
  Serial.printf("Device: %s  FW: %s  Source: %s\n", DEVICE_ID, FW_VERSION, SOURCE_LABEL);

#if SECRETS_ARE_PLACEHOLDERS
  Serial.println("Credentials: placeholders only (AWS not configured)");
#endif

  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);

  WiFi.onEvent(onWiFiEvent);

  setupMqtt();
}

// Determine CO status
void updateCOStatus() {
  level = classifyCo(co, WARNING_THRESHOLD, DANGER_THRESHOLD, CRITICAL_THRESHOLD);
  status = levelName(level);
}

// Non-blocking LED and buzzer alarm.
// Uses only millis(), never the network: Wi-Fi/NTP/MQTT cannot delay it.
void updateAlarm(unsigned long currentMillis) {
  alarmUpdate(alarmState, level, (uint32_t)currentMillis,
              DANGER_BLINK_MS, CRITICAL_BLINK_MS);

  // Only touch the pins when the desired state changes
  static int8_t appliedLed = -1;
  static int8_t appliedBuzzer = -1;

  if (appliedLed != (int8_t)alarmState.led) {
    appliedLed = alarmState.led;
    digitalWrite(LED_PIN, alarmState.led ? HIGH : LOW);
  }

  if (appliedBuzzer != (int8_t)alarmState.buzzer) {
    appliedBuzzer = alarmState.buzzer;
    buzzerHardware(alarmState.buzzer);
  }
}

// Runtime self-check: parse the payload we just built and verify the contract rules.
bool selfCheckPayload(const char* json, size_t len) {
  if (len == 0 || len > CONTRACT_MAX_PAYLOAD) return false;

  StaticJsonDocument<256> doc;
  if (deserializeJson(doc, json) != DeserializationError::Ok) return false;

  if (strcmp(doc["deviceId"] | "", DEVICE_ID) != 0) return false;
  if (!doc["ts"].is<long>()) return false;
  if (!doc["co_ppm"].is<float>()) return false;
  if (doc["co_ppm"].as<float>() < 0.0f) return false;
  if (strcmp(doc["fw"] | "", FW_VERSION) != 0) return false;
  if (strcmp(doc["source"] | "", SOURCE_LABEL) != 0) return false;

  // Optional fields: if present they must be numbers (never null/NaN)
  if (!doc["temp_c"].isNull() && !doc["temp_c"].is<float>()) return false;
  if (!doc["humidity"].isNull() && !doc["humidity"].is<float>()) return false;

  return coPpmHasOneDecimal(json);
}

// ---------- MQTT over TLS (separate FreeRTOS task) ----------
// Needs: real secrets.h, Wi-Fi up, valid NTP time (TLS checks certificate dates).
// The server certificate is ALWAYS verified against the Root CA. setInsecure() is never used.
// Everything that can block (TLS handshake, connect, publish) happens in mqttTask on core 0.
// loop() and the alarm run on core 1 and never wait for it.
void mqttTask(void*) {
  unsigned long backoff = MQTT_BACKOFF_START;
  unsigned long nextAttempt = 0;
  bool wasConnected = false;
  int attempts = 0;
  MqttMsg msg;

  for (;;) {
    if (mqtt.connected()) {
      if (!wasConnected) {
        wasConnected = true;
        mqttConnectedFlag = true;
        backoff = MQTT_BACKOFF_START;
        Serial.printf("[MQTT] Connected as %s, topic %s\n", DEVICE_ID, mqttTopic);
      }
      mqtt.loop();
    } else {
      mqttConnectedFlag = false;
      if (wasConnected) {
        wasConnected = false;
        nextAttempt = millis();
        Serial.printf("[MQTT] Connection lost (state %d). Will retry.\n", mqtt.state());
      }

      // TLS needs Wi-Fi and a valid clock
      if (WiFi.status() == WL_CONNECTED && timeSynced &&
          (long)(millis() - nextAttempt) >= 0) {
        attempts++;
        Serial.printf("[MQTT] Attempt %d: connecting to %s:%d ...\n",
                      attempts, AWS_IOT_ENDPOINT, AWS_IOT_PORT);
        unsigned long t0 = millis();
        bool ok = mqtt.connect(DEVICE_ID);          // client id = Thing name
        unsigned long took = millis() - t0;

        if (ok) {
          Serial.printf("[MQTT] connect() succeeded in %lu ms\n", took);
        } else {
          // state: -4 timeout, -2 network/TLS failed, 5 not authorized (policy/cert/thing mismatch)
          Serial.printf("[MQTT] connect() FAILED in %lu ms, state %d. Retry in %lu ms\n",
                        took, mqtt.state(), backoff);
          nextAttempt = millis() + backoff;
          backoff = min(backoff * 2, MQTT_BACKOFF_MAX);
        }
        vTaskDelay(pdMS_TO_TICKS(20));          // always give IDLE0 / system tasks a turn after a TLS attempt
      }
    }

    // Wait up to 50 ms for the next payload (also paces this task)
    if (xQueueReceive(mqttQueue, &msg, pdMS_TO_TICKS(50)) == pdTRUE) {
      if (mqtt.connected()) {
        bool ok = mqtt.publish(mqttTopic, (const uint8_t*)msg.buf, msg.len, false);   // QoS 0
        if (ok) mqttPublishOk++; else mqttPublishFail++;
        Serial.printf("[PUB] %s -> %s (ok=%lu fail=%lu)\n", mqttTopic, ok ? "OK" : "FAIL",
                      mqttPublishOk, mqttPublishFail);
      } else {
        mqttPublishFail++;    // stale readings are dropped, never queued up
        Serial.println("[PUB] Not sent: MQTT not connected");
      }
    }
  }
}

void setupMqtt() {
#if SECRETS_ARE_PLACEHOLDERS
  Serial.println("[MQTT] Disabled: secrets.h not configured (placeholders). Alarm and telemetry print still work.");
#else
  snprintf(mqttTopic, sizeof(mqttTopic), "angithi/%s/telemetry", DEVICE_ID);

  tlsClient.setCACert(AWS_ROOT_CA);
  tlsClient.setCertificate(AWS_DEVICE_CERT);
  tlsClient.setPrivateKey(AWS_DEVICE_KEY);
  tlsClient.setHandshakeTimeout(MQTT_TLS_HANDSHAKE_S);
  mqtt.setServer(AWS_IOT_ENDPOINT, AWS_IOT_PORT);
  mqtt.setBufferSize(MQTT_BUFFER_BYTES);
  mqtt.setKeepAlive(MQTT_KEEPALIVE_S);
  mqtt.setSocketTimeout(MQTT_SOCKET_TIMEOUT_S);

  mqttQueue = xQueueCreate(1, sizeof(MqttMsg));
  if (mqttQueue == nullptr ||
      xTaskCreatePinnedToCore(mqttTask, "mqtt", MQTT_TASK_STACK, nullptr,
                              MQTT_TASK_PRIORITY, nullptr, MQTT_TASK_CORE) != pdPASS) {
    Serial.println("[MQTT] ERROR: could not start MQTT task (alarm unaffected)");
    return;
  }
  mqttEnabled = true;
  Serial.println("[MQTT] Task started (waits for Wi-Fi and NTP before connecting)");
#endif
}

// Hand a payload that already passed the contract self-check to the MQTT task. Never blocks.
void mqttPublishTelemetry(const char* payload, size_t len) {
  if (!mqttEnabled) {
    Serial.println("[PUB] Not sent: MQTT disabled (placeholder credentials)");
    return;
  }
  if (len >= TELEMETRY_BUF_SIZE) return;
  MqttMsg msg;
  memcpy(msg.buf, payload, len);
  msg.buf[len] = '\0';
  msg.len = (uint16_t)len;
  xQueueOverwrite(mqttQueue, &msg);    // replaces an unsent older reading, returns immediately
}

// Build the telemetry payload from the latest sample and hand it to the MQTT task
void publishTelemetry(unsigned long now) {
  time_t t = time(nullptr);

  // Real NTP time when available; 0 means "clock not synced" (allowed by the contract).
  uint32_t ts = (timeSynced && t >= MIN_VALID_TIME) ? (uint32_t)t : 0;

  bool tempOk = dhtTempValid(temperature, DHT_TEMP_MIN_C, DHT_TEMP_MAX_C);
  bool humOk = dhtHumidityValid(humidity, DHT_HUM_MIN, DHT_HUM_MAX);

  size_t len = buildTelemetryPayload(
    telemetryBuf, sizeof(telemetryBuf),
    DEVICE_ID, ts, (float)co,
    temperature, tempOk,
    humidity, humOk,
    FW_VERSION, SOURCE_LABEL
  );

  if (len == 0) {
    Serial.println("\n[TELEMETRY] ERROR: payload could not be built (not sent)");
    return;
  }

  telemetryCount++;

  Serial.println("\n--- TELEMETRY (every 5 s) ---");
  Serial.printf("#%lu  %u bytes  %lu ms since previous\n",
                telemetryCount, (unsigned)len,
                telemetryCount > 1 ? (now - lastTelemetryAt) : 0UL);
  Serial.println(telemetryBuf);
  bool valid = selfCheckPayload(telemetryBuf, len);
  Serial.println(valid
                   ? "self-check: PASS (valid JSON, contract fields, one-decimal co_ppm)"
                   : "self-check: FAIL");
  Serial.println("-----------------------------");

  lastTelemetryAt = now;

  if (valid) mqttPublishTelemetry(telemetryBuf, len);   // invalid payloads are never published
  else Serial.println("[PUB] Not sent: payload failed self-check");
}

// Read sensors
void readSensors() {
  int potValue = analogRead(POT_PIN);

  co = map(potValue, 0, ADC_MAX, 0, CO_SIM_MAX);
  co = constrain(co, 0, CO_SIM_MAX);

  temperature = dht.readTemperature();
  humidity = dht.readHumidity();

  updateCOStatus();

  Serial.println("\n========== ANGITHI ==========");

  Serial.print("Potentiometer: ");
  Serial.println(potValue);

  Serial.print("Simulated CO: ");
  Serial.print(co);
  Serial.println(" ppm");

  Serial.print("Status: ");
  Serial.println(status);

  if (!isnan(temperature) && !isnan(humidity)) {
    Serial.print("Temperature: ");
    Serial.print(temperature, 1);
    Serial.println(" C");

    Serial.print("Humidity: ");
    Serial.print(humidity, 1);
    Serial.println(" %");
  }
  else {
    Serial.println("DHT22: ERROR - Check wiring (temp/humidity omitted from telemetry)");
  }

  Serial.print("Wi-Fi: ");

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("CONNECTED");
  }
  else {
    Serial.print("DISCONNECTED (");
    Serial.print(wifiStatusName(WiFi.status()));
    Serial.println(")");
  }

  Serial.print("Timestamp: ");

  if (timeSynced) {
    Serial.print("SYNCED (");
    Serial.print((long)time(nullptr));
    Serial.println(")");
  }
  else {
    Serial.println("NOT SYNCED");
  }

  Serial.println("=============================");
}

void loop() {
  unsigned long currentMillis = millis();

  // 1 s timer: read sensors and update the CO status
  if (intervalElapsed((uint32_t)currentMillis, (uint32_t)previousSensorMillis, SENSOR_INTERVAL_MS)) {
    previousSensorMillis = currentMillis;
    readSensors();
    sensorsReady = true;
  }

  // Keep alarm independent of networking
  updateAlarm(currentMillis);

  // 5 s timer: build telemetry (independent of the 1 s sensor timer)
  if (sensorsReady &&
      intervalElapsed((uint32_t)currentMillis, (uint32_t)previousTelemetryMillis, TELEMETRY_INTERVAL_MS)) {
    previousTelemetryMillis = currentMillis;
    publishTelemetry(currentMillis);
  }

  // Network functions do not wait
  updateWiFi(currentMillis);
  updateNTP(currentMillis);
}
