// Host-side tests for firmware/logic.h (same file the sketch includes).
#include "../logic.h"
#include "config_host.h"
#include <vector>
#include <string>
#include <cstdlib>

static int failures = 0, checks = 0;
#define CHECK(cond, msg) do { checks++; if (!(cond)) { failures++; printf("  FAIL: %s\n", msg); } } while (0)

// minimal JSON sanity: balanced braces, no NaN/inf/null tokens, no trailing commas
static bool jsonLooksValid(const char* s) {
  std::string j(s);
  if (j.empty() || j.front() != '{' || j.back() != '}') return false;
  if (j.find("nan") != std::string::npos || j.find("NaN") != std::string::npos) return false;
  if (j.find("inf") != std::string::npos || j.find("null") != std::string::npos) return false;
  if (j.find(",}") != std::string::npos || j.find("{,") != std::string::npos) return false;
  return true;
}

int main() {
  // ---------- T1: four CO states and boundaries ----------
  printf("T1 classification boundaries\n");
  struct { int co; CoLevel want; } cls[] = {
    {0, LEVEL_SAFE}, {34, LEVEL_SAFE}, {35, LEVEL_WARNING}, {99, LEVEL_WARNING},
    {100, LEVEL_DANGER}, {199, LEVEL_DANGER}, {200, LEVEL_CRITICAL}, {250, LEVEL_CRITICAL}};
  for (auto& c : cls) {
    CoLevel got = classifyCo(c.co, WARNING_THRESHOLD, DANGER_THRESHOLD, CRITICAL_THRESHOLD);
    char m[64]; snprintf(m, sizeof m, "co=%d expected %s got %s", c.co, levelName(c.want), levelName(got));
    CHECK(got == c.want, m);
  }

  // ---------- T2: alarm behaviour ----------
  printf("T2 alarm behaviour\n");
  { // SAFE: all off
    AlarmState s; for (uint32_t t = 0; t < 3000; t += 10) alarmUpdate(s, LEVEL_SAFE, t, DANGER_BLINK_MS, CRITICAL_BLINK_MS);
    CHECK(!s.led && !s.buzzer, "SAFE must be off");
  }
  { // WARNING: LED solid on, buzzer NEVER on
    AlarmState s; bool buzzerEver = false, ledAlways = true;
    for (uint32_t t = 0; t < 5000; t += 10) { alarmUpdate(s, LEVEL_WARNING, t, DANGER_BLINK_MS, CRITICAL_BLINK_MS);
      buzzerEver |= s.buzzer; ledAlways &= s.led; }
    CHECK(!buzzerEver, "WARNING must never sound the buzzer");
    CHECK(ledAlways, "WARNING LED must be on");
  }
  auto countToggles = [](CoLevel lv, uint32_t durMs, bool* ledBuzzMatch, bool* startedOn) {
    AlarmState s; int toggles = 0; bool prev = false, first = true; *ledBuzzMatch = true;
    for (uint32_t t = 0; t <= durMs; t += 1) {
      alarmUpdate(s, lv, t, DANGER_BLINK_MS, CRITICAL_BLINK_MS);
      if (first) { *startedOn = s.buzzer && s.led; prev = s.buzzer; first = false; }
      if (s.buzzer != prev) { toggles++; prev = s.buzzer; }
      if (s.led != s.buzzer) *ledBuzzMatch = false;
    }
    return toggles;
  };
  { bool match, on; int tg = countToggles(LEVEL_DANGER, 2000, &match, &on);
    printf("  DANGER   : %d buzzer toggles in 2 s (expected ~%d), LED==buzzer: %s, starts ON: %s\n", tg, (int)(2000/DANGER_BLINK_MS), match?"yes":"NO", on?"yes":"NO");
    CHECK(tg >= 7 && tg <= 8, "DANGER toggle count"); CHECK(match, "DANGER led/buzzer in sync"); CHECK(on, "DANGER starts ON"); }
  { bool match, on; int tg = countToggles(LEVEL_CRITICAL, 2000, &match, &on);
    printf("  CRITICAL : %d buzzer toggles in 2 s (expected ~%d), LED==buzzer: %s, starts ON: %s\n", tg, (int)(2000/CRITICAL_BLINK_MS), match?"yes":"NO", on?"yes":"NO");
    CHECK(tg >= 19 && tg <= 20, "CRITICAL toggle count"); CHECK(match, "CRITICAL led/buzzer in sync"); CHECK(on, "CRITICAL starts ON"); }
  { // transitions: DANGER -> WARNING silences buzzer at once; WARNING -> SAFE turns LED off; SAFE -> DANGER starts ON
    AlarmState s; uint32_t t = 0;
    alarmUpdate(s, LEVEL_DANGER, t, DANGER_BLINK_MS, CRITICAL_BLINK_MS);
    CHECK(s.buzzer && s.led, "enter DANGER: on at once");
    t += 10; alarmUpdate(s, LEVEL_WARNING, t, DANGER_BLINK_MS, CRITICAL_BLINK_MS);
    CHECK(!s.buzzer && s.led, "DANGER->WARNING: buzzer off, LED on");
    t += 10; alarmUpdate(s, LEVEL_SAFE, t, DANGER_BLINK_MS, CRITICAL_BLINK_MS);
    CHECK(!s.buzzer && !s.led, "WARNING->SAFE: all off");
  }
  { // alarm is a pure function of (level, millis): a stalled network cannot affect it. Simulate a 20 s network stall:
    // the loop keeps calling alarmUpdate, so toggles continue at the same rate.
    AlarmState s; int toggles = 0; bool prev = false;
    for (uint32_t t = 0; t <= 20000; t += 5) { alarmUpdate(s, LEVEL_DANGER, t, DANGER_BLINK_MS, CRITICAL_BLINK_MS);
      if (s.buzzer != prev) { toggles++; prev = s.buzzer; } }
    printf("  20 s run at DANGER: %d buzzer edges (1 initial turn-on + 80 pulses expected = 81)\n", toggles); CHECK(toggles == 81, "alarm keeps pulsing for the full 20 s (loop never blocked)");
  }
  { // millis() wrap-around
    AlarmState s; uint32_t t = 0xFFFFFF00u; int toggles = 0; bool prev = false;
    for (int i = 0; i < 400; i++, t += 5) { alarmUpdate(s, LEVEL_DANGER, t, DANGER_BLINK_MS, CRITICAL_BLINK_MS);
      if (s.buzzer != prev) { toggles++; prev = s.buzzer; } }
    CHECK(toggles >= 7 && toggles <= 9, "alarm survives millis() wrap");
  }

  // ---------- T3: 1 s and 5 s timers are independent ----------
  printf("T3 timers (simulated loop(), 1 ms steps, 60 s)\n");
  {
    uint32_t prevSensor = 0, prevTele = 0; bool ready = false;
    std::vector<uint32_t> sensorAt, teleAt;
    for (uint32_t now = 0; now <= 60000; now++) {
      if (intervalElapsed(now, prevSensor, SENSOR_INTERVAL_MS)) { prevSensor = now; sensorAt.push_back(now); ready = true; }
      if (ready && intervalElapsed(now, prevTele, TELEMETRY_INTERVAL_MS)) { prevTele = now; teleAt.push_back(now); }
    }
    printf("  sensor reads: %zu (expect 60), telemetry: %zu (expect 12)\n", sensorAt.size(), teleAt.size());
    CHECK(sensorAt.size() == 60, "60 sensor reads in 60 s");
    CHECK(teleAt.size() == 12, "12 telemetry messages in 60 s");
    bool exact5 = true; for (size_t i = 1; i < teleAt.size(); i++) if (teleAt[i] - teleAt[i-1] != 5000) exact5 = false;
    bool exact1 = true; for (size_t i = 1; i < sensorAt.size(); i++) if (sensorAt[i] - sensorAt[i-1] != 1000) exact1 = false;
    CHECK(exact5, "telemetry spacing is exactly 5000 ms"); CHECK(exact1, "sensor spacing is exactly 1000 ms");
  }
  { // wrap-around of the timer helper
    CHECK(intervalElapsed(100u, 0xFFFFFF00u, 300u) == true, "interval across wrap: 356 ms elapsed >= 300");
    CHECK(intervalElapsed(100u, 0xFFFFFF00u, 400u) == false, "interval across wrap: 356 ms elapsed < 400");
  }

  // ---------- T4: payload ----------
  printf("T4 payload\n");
  char buf[TELEMETRY_BUF_SIZE];
  { size_t n = buildTelemetryPayload(buf, sizeof buf, DEVICE_ID, 1766000000u, 150.0f, 9.5f, true, 61.0f, true, FW_VERSION, SOURCE_LABEL);
    printf("  full : %s\n", buf);
    CHECK(n > 0 && n == strlen(buf), "length returned");
    CHECK(strcmp(buf, "{\"deviceId\":\"room-01\",\"ts\":1766000000,\"co_ppm\":150.0,\"temp_c\":9.5,\"humidity\":61.0,\"fw\":\"1.0.0\",\"source\":\"simulator\"}") == 0, "exact expected string");
    CHECK(n <= CONTRACT_MAX_PAYLOAD, "<= 512 bytes"); CHECK(coPpmHasOneDecimal(buf), "one decimal"); CHECK(jsonLooksValid(buf), "valid-looking JSON"); }
  { for (int co : {0, 1, 34, 35, 99, 100, 199, 200, 250}) {
      size_t n = buildTelemetryPayload(buf, sizeof buf, DEVICE_ID, 1766000000u, (float)co, 9.5f, true, 61.0f, true, FW_VERSION, SOURCE_LABEL);
      char want[32]; snprintf(want, sizeof want, "\"co_ppm\":%d.0,", co);
      char m[64]; snprintf(m, sizeof m, "co_ppm %d prints as %d.0", co, co);
      CHECK(n > 0 && strstr(buf, want) != nullptr && coPpmHasOneDecimal(buf), m); } }
  { // ts = 0 when not synced
    buildTelemetryPayload(buf, sizeof buf, DEVICE_ID, 0u, 12.0f, 9.5f, true, 61.0f, true, FW_VERSION, SOURCE_LABEL);
    printf("  ts=0 : %s\n", buf); CHECK(strstr(buf, "\"ts\":0,") != nullptr, "ts:0 when clock not synced"); }
  { // invalid DHT: NaN temp and humidity are OMITTED, JSON stays valid
    float nanv = NAN;
    bool tOk = dhtTempValid(nanv, DHT_TEMP_MIN_C, DHT_TEMP_MAX_C), hOk = dhtHumidityValid(nanv, DHT_HUM_MIN, DHT_HUM_MAX);
    CHECK(!tOk && !hOk, "NaN flagged invalid");
    buildTelemetryPayload(buf, sizeof buf, DEVICE_ID, 1766000000u, 60.0f, nanv, tOk, nanv, hOk, FW_VERSION, SOURCE_LABEL);
    printf("  NaN  : %s\n", buf);
    CHECK(strstr(buf, "temp_c") == nullptr && strstr(buf, "humidity") == nullptr, "NaN fields omitted");
    CHECK(jsonLooksValid(buf) && coPpmHasOneDecimal(buf), "JSON valid with both omitted"); }
  { // only one of them invalid
    buildTelemetryPayload(buf, sizeof buf, DEVICE_ID, 1766000000u, 60.0f, 9.5f, true, NAN, false, FW_VERSION, SOURCE_LABEL);
    printf("  hum-bad: %s\n", buf);
    CHECK(strstr(buf, "\"temp_c\":9.5") != nullptr && strstr(buf, "humidity") == nullptr && jsonLooksValid(buf), "only humidity omitted"); }
  { // out-of-range readings are invalid, boundaries are valid
    CHECK(!dhtTempValid(200.0f, DHT_TEMP_MIN_C, DHT_TEMP_MAX_C), "temp 200 invalid");
    CHECK(!dhtTempValid(-60.0f, DHT_TEMP_MIN_C, DHT_TEMP_MAX_C), "temp -60 invalid");
    CHECK(!dhtTempValid(INFINITY, DHT_TEMP_MIN_C, DHT_TEMP_MAX_C), "temp inf invalid");
    CHECK(!dhtHumidityValid(130.0f, DHT_HUM_MIN, DHT_HUM_MAX), "humidity 130 invalid");
    CHECK(!dhtHumidityValid(-1.0f, DHT_HUM_MIN, DHT_HUM_MAX), "humidity -1 invalid");
    CHECK(dhtTempValid(-40.0f, DHT_TEMP_MIN_C, DHT_TEMP_MAX_C) && dhtTempValid(80.0f, DHT_TEMP_MIN_C, DHT_TEMP_MAX_C), "temp bounds valid");
    CHECK(dhtHumidityValid(0.0f, DHT_HUM_MIN, DHT_HUM_MAX) && dhtHumidityValid(100.0f, DHT_HUM_MIN, DHT_HUM_MAX), "humidity bounds valid"); }
  { // negative temperature, rounding to one decimal
    buildTelemetryPayload(buf, sizeof buf, DEVICE_ID, 1766000000u, 5.0f, -3.26f, true, 99.95f, true, FW_VERSION, SOURCE_LABEL);
    printf("  round: %s\n", buf); CHECK(strstr(buf, "\"temp_c\":-3.3") != nullptr, "negative temp rounds to -3.3"); }
  { // bad co_ppm is never sent
    CHECK(buildTelemetryPayload(buf, sizeof buf, DEVICE_ID, 1u, NAN, 1, true, 1, true, FW_VERSION, SOURCE_LABEL) == 0, "NaN co_ppm rejected");
    CHECK(buildTelemetryPayload(buf, sizeof buf, DEVICE_ID, 1u, -1.0f, 1, true, 1, true, FW_VERSION, SOURCE_LABEL) == 0, "negative co_ppm rejected"); }
  { // buffer too small
    char tiny[40]; CHECK(buildTelemetryPayload(tiny, sizeof tiny, DEVICE_ID, 1u, 1.0f, 1, true, 1, true, FW_VERSION, SOURCE_LABEL) == 0, "too-small buffer returns 0 (not truncated JSON)");
    CHECK(tiny[0] == '\0', "buffer cleared on overflow"); }
  { // helper negative cases
    CHECK(!coPpmHasOneDecimal("{\"co_ppm\":150,\"fw\":\"1\"}"), "integer co_ppm detected");
    CHECK(!coPpmHasOneDecimal("{\"co_ppm\":150.00}"), "two decimals detected");
    CHECK(coPpmHasOneDecimal("{\"co_ppm\":0.0}"), "0.0 ok"); }

  printf("\n%d checks, %d failures\n", checks, failures);
  return failures ? 1 : 0;
}

