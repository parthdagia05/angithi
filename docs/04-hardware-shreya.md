# 04 · Hardware Guide (owner: Shreya)

**Your goal in one sentence:** get a CO number from a sensor into AWS IoT Core every 5 seconds, in the exact JSON from `03-contract.md`, and make a local buzzer scream when it's high.

**The software team never waits for you.** They test with a Python simulator that publishes the same JSON to the same topic. Your job is to make the real device indistinguishable from that simulator. The hardware makes the demo *real*; the software is what is judged.

---

## 1. Build ladder (stop at whichever rung time allows)

Each rung publishes to the **same topic with the same JSON**, so you can climb without breaking anyone.

| Rung | What | Proves | Target |
|---|---|---|---|
| **R0** | ESP32 prints fake values on Serial | Toolchain works | Day 1, first hour |
| **R1** | ESP32 + **potentiometer** on an ADC pin, mapped to 0–300 "ppm", publishing to IoT Core. Mark `"source":"sensor"` only when a real sensor is attached; for R1 use `"source":"simulator"`. | The entire Wi-Fi → TLS → IoT Core → Lambda → dashboard path | **End of Day 1** |
| **R2** | ESP32 + **MQ-7** (or MQ-9) + buzzer + LED | Real gas sensing, local alarm | Day 2 midday |
| **R3** | Swap MQ-7 for an **electrochemical I2C CO sensor** (if you can source one) | Better accuracy | Only if parts arrive. Do not chase it. |
| **R4** | Enclosure + DHT22/BME280 + clean wiring | Looks good on camera | Day 3 morning |

**If no hardware arrives at all:** the project still ships. Rung R1 can be done in the **Wokwi** online ESP32 simulator (potentiometer part), or skip firmware and use the Python simulator. The demo video says "simulated sensor" honestly. Judges are scoring the software.

---

## 2. Bill of materials

| Part | Qty | Notes |
|---|---|---|
| ESP32 DevKit (30 or 38 pin) | 1 (buy 2 as a spare) | Any ESP32-WROOM DevKit |
| MQ-7 CO sensor module (4-pin, with AO output) | 1–2 | Cheapest and easy to find in India. Crude. See §4 |
| *or* DFRobot Gravity I2C electrochemical CO sensor | 1 | Verify the exact part (SEN0466-style, 0–1000 ppm) on DFRobot's wiki. Needs no heater cycle |
| Active buzzer 5 V (or 3.3 V) | 1 | Active, not passive, so it only needs HIGH |
| LEDs red/green + 220 Ω | 2 + 2 | Status |
| 10 kΩ + 20 kΩ resistors | 1 each | Voltage divider for MQ-7 AO → ESP32 ADC (see §3) |
| NPN transistor (BC547/2N2222) + 1 kΩ | 1 | Only if you drive the buzzer from 5 V or run the MQ-7 heating cycle |
| 10 kΩ potentiometer | 1 | R1 stand-in sensor |
| DHT22 or BME280 | optional | Temperature/humidity for the dashboard |
| Breadboard, jumpers, USB cable, 5 V/1 A+ USB power bank/adapter | | The MQ-7 heater draws ~150 mA; use a real supply, not a weak USB port |
| Small plastic box (clear lid ideal) | 1 | Enclosure + the "closed box" demo |

---

## 3. Wiring (ESP32 DevKit)

```
MQ-7 module        ESP32
 VCC  ───────────  VIN (5 V from USB)
 GND  ───────────  GND
 AO   ──[10k]──┬── GPIO34 (ADC1_CH6)      ← divider: AO → 10k → node → 20k → GND
               └─[20k]── GND                 node = 2/3 of AO, so 5 V → 3.3 V max
 
Buzzer (+) ──[GPIO25]   Buzzer (–) ── GND   (active buzzer, small current)
Red LED   ── 220Ω ── GPIO26 ── GND
Green LED ── 220Ω ── GPIO27 ── GND
DHT22 data ── GPIO4 (+ 10k pull-up to 3V3)  (optional)
I2C sensor: SDA GPIO21, SCL GPIO22, VCC 3V3 or 5V per module, GND  (R3)
```

Hard rules:
1. **ADC pins:** use ADC1 (GPIO 32–39). **ADC2 pins stop working when Wi-Fi is on.** This is the classic ESP32 trap.
2. **Never feed 5 V into an ESP32 GPIO.** The MQ-7 module's AO can reach 5 V, hence the divider.
3. **Common ground** for everything.
4. ESP32 ADC is noisy and non-linear. Average 16–32 samples per reading.

---

## 4. The MQ-7 honesty section (read before you calibrate)

The MQ-7 is a heated metal-oxide sensor. It is **cross-sensitive** (hydrogen, alcohol, smoke, LPG/butane) and drifts. We use it as an **indicative** CO sensor and say so.

**Warm-up:** let the heater run **5 minutes (ideally more) before trusting values**. A brand-new sensor benefits from 24 h burn-in. If you can, power it the evening before you need it.

**Simple mode (recommended for 3 days):** run the heater at constant 5 V (just wire VCC to 5 V). Accuracy is lower than the datasheet's 60 s @5 V / 90 s @1.4 V cycle, but it is stable enough to show a clear rise. Implement the cycle only if you finish everything else.

**Calibration in 5 minutes (no CO needed):**
1. Warm up, in fresh air, for 5+ min.
2. Take the average of 100 ADC readings → compute `Rs` (sensor resistance) → this is `R0` in clean air (store in flash/`config.h`).
3. Runtime: `ratio = Rs / R0`; approximate ppm with the commonly used community fit
   `ppm ≈ 99.042 × ratio^(−1.518)` (clean air → ~0–10 ppm, ratio < 1 → higher).
4. Clamp the output to 0–1000. Round to 1 decimal.

`Rs = RL × (Vcc − Vout) / Vout` with `RL` = the module's load resistor (usually 10 kΩ; read it off the board), `Vout` = the AO voltage you reconstruct from the ADC (undo the 2/3 divider: `Vout = Vadc × 1.5`).

This gives **approximate, relative** ppm. Tell the team the numbers are indicative. **Don't claim "accurate to ±5 ppm."** If the numbers look wrong, set the thresholds against your own sensor's behaviour (agree any change in `03-contract.md`).

**Demo stimulus (safe):** do **not** burn coal or build a flame inside a closed box. Use a short puff of **unlit butane lighter gas** or **agarbatti/incense smoke** near the sensor, or a **tiny candle in an open, ventilated space** with an adult present. These raise the MQ-7 reading clearly and are controllable. The video can say "simulated carbon-monoxide-like exposure". Alcohol-wipe fumes also trigger it. The first time, test and know how fast it rises and recovers (recovery can take minutes).

---

## 5. AWS IoT Core setup (you do this, 30 min, Day 1)

Console access: the backend teammate gives you an IAM user (`AWSIoTFullAccess` is enough), region **us-east-1**.
The **Thing `room-01`** and the **policy `angithi-wokwi-policy`** already exist (created by `tools/iot_provision.sh`, not by the SAM stack). Do **not** create them again.

1. **IoT Core → Security → Certificates → Add certificate → Auto-generate**, then **Activate** it.
2. Attach the policy **`angithi-wokwi-policy`** to that certificate, and attach the certificate to the existing Thing **`room-01`**.
   The MQTT client id must be exactly `room-01`: the policy allows `iot:Connect` only when the client id equals the Thing name.
   For reference, the policy contains:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {"Effect":"Allow","Action":"iot:Connect",
        "Resource":"arn:aws:iot:us-east-1:<ACCOUNT_ID>:client/${iot:Connection.Thing.ThingName}"},
       {"Effect":"Allow","Action":"iot:Publish",
        "Resource":"arn:aws:iot:us-east-1:<ACCOUNT_ID>:topic/angithi/${iot:Connection.Thing.ThingName}/telemetry"}
     ]
   }
   ```
3. **Download** device cert, private key, and **Amazon Root CA 1**. They download once. Put them in `firmware/secrets.h` (git-ignored). Never commit, never paste in chat.
4. Get the endpoint: IoT Core → Settings → **Device data endpoint** (`xxxx-ats.iot.us-east-1.amazonaws.com`). Put it in `secrets.h`.
5. Test **before** writing firmware: IoT Core → **MQTT test client** → subscribe to `angithi/+/telemetry`. Then run the firmware; messages must appear.
6. Do **not** create the IoT Rule. The backend stack already created `angithi_telemetry_rule`; when a message arrives you will see the Lambda `angithi-ingest` invoked in CloudWatch, and the reading appears in `GET /rooms/room-01/readings` (see `docs/ENDPOINTS.md` for the live values).

**Connectivity traps at venues:** hackathon Wi-Fi often blocks port 8883 or has a captive portal. **Use your phone hotspot** for the device. Keep SSID/password in `secrets.h`. If 8883 is blocked everywhere, AWS IoT also supports MQTT over TLS on port 443 using ALPN, a fallback that needs library support. Hotspot first.

---

## 6. Firmware skeleton (Arduino, ESP32 core 2.x/3.x)

Libraries: `PubSubClient`, `ArduinoJson` (v7), `WiFi`, `WiFiClientSecure`, optional `DHT sensor library`. PlatformIO or Arduino IDE both fine.

`firmware/secrets.h` (git-ignored; keep a `secrets.example.h` in git):
```cpp
#pragma once
#define WIFI_SSID     "your-hotspot"
#define WIFI_PASS     "your-pass"
#define AWS_ENDPOINT  "xxxx-ats.iot.us-east-1.amazonaws.com"
#define DEVICE_ID     "room-01"
static const char AWS_ROOT_CA[]   PROGMEM = R"EOF(-----BEGIN CERTIFICATE-----...-----END CERTIFICATE-----)EOF";
static const char AWS_DEVICE_CERT[] PROGMEM = R"EOF(-----BEGIN CERTIFICATE-----...-----END CERTIFICATE-----)EOF";
static const char AWS_DEVICE_KEY[]  PROGMEM = R"EOF(-----BEGIN RSA PRIVATE KEY-----...-----END RSA PRIVATE KEY-----)EOF";
```

`firmware/angithi.ino`:
```cpp
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <time.h>
#include "secrets.h"

// ---- config (keep in sync with docs/03-contract.md) ----
#define PIN_MQ      34
#define PIN_BUZZ    25
#define PIN_LED_R   26
#define PIN_LED_G   27
#define PUBLISH_MS  5000
#define TH_WARN     35.0
#define TH_DANGER   100.0
#define FW_VERSION  "0.1.0"
#define USE_POT_STANDIN 1   // 1 = potentiometer (R1, source="simulator"); 0 = real MQ-7
float R0 = 10000.0;         // set from calibration (clean-air Rs)
const float RL = 10000.0;   // module load resistor

WiFiClientSecure net;
PubSubClient mqtt(net);
String topic = String("angithi/") + DEVICE_ID + "/telemetry";

float readAdcVolts() {                       // average 32 samples, return volts at the pin
  uint32_t acc = 0;
  for (int i = 0; i < 32; i++) { acc += analogRead(PIN_MQ); delay(2); }
  return (acc / 32.0f) / 4095.0f * 3.3f;
}

float readCoPpm() {
#if USE_POT_STANDIN
  return readAdcVolts() / 3.3f * 300.0f;     // 0..300 fake ppm
#else
  float vOut = readAdcVolts() * 1.5f;        // undo 10k/20k divider
  if (vOut < 0.05f) return 0;
  float rs = RL * (5.0f - vOut) / vOut;
  float ratio = rs / R0;
  float ppm = 99.042f * powf(ratio, -1.518f);
  return constrain(ppm, 0.0f, 1000.0f);
#endif
}

void connectWifi() {
  WiFi.mode(WIFI_STA); WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print('.'); }
  configTime(0, 0, "pool.ntp.org", "time.google.com");     // TLS and ts need real time
  time_t now = 0; while ((now = time(nullptr)) < 1700000000) delay(300);
}

void connectMqtt() {
  net.setCACert(AWS_ROOT_CA);
  net.setCertificate(AWS_DEVICE_CERT);
  net.setPrivateKey(AWS_DEVICE_KEY);
  mqtt.setServer(AWS_ENDPOINT, 8883);
  mqtt.setBufferSize(512);
  while (!mqtt.connected()) {
    if (!mqtt.connect(DEVICE_ID)) { Serial.printf("mqtt rc=%d\n", mqtt.state()); delay(2000); }
  }
}

void alarm(float ppm) {                      // LOCAL alarm works even if Wi-Fi/AWS is down
  bool danger = ppm >= TH_DANGER, warn = ppm >= TH_WARN;
  digitalWrite(PIN_LED_R, warn);
  digitalWrite(PIN_LED_G, !warn);
  digitalWrite(PIN_BUZZ, danger && ((millis() / 400) % 2));  // beep pattern
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUZZ, OUTPUT); pinMode(PIN_LED_R, OUTPUT); pinMode(PIN_LED_G, OUTPUT);
  analogReadResolution(12);
  connectWifi(); connectMqtt();
}

unsigned long lastPub = 0;
void loop() {
  float ppm = readCoPpm();
  alarm(ppm);                                // runs every loop, independent of network
  if (WiFi.status() != WL_CONNECTED) connectWifi();
  if (!mqtt.connected()) connectMqtt();
  mqtt.loop();
  if (millis() - lastPub >= PUBLISH_MS) {
    lastPub = millis();
    JsonDocument d;
    d["deviceId"] = DEVICE_ID;
    d["ts"]       = (uint32_t)time(nullptr);
    d["co_ppm"]   = roundf(ppm * 10) / 10.0;
    d["fw"]       = FW_VERSION;
    d["source"]   = USE_POT_STANDIN ? "simulator" : "sensor";
    char buf[256]; size_t n = serializeJson(d, buf);
    bool ok = mqtt.publish(topic.c_str(), (const uint8_t*)buf, n);
    Serial.printf("%s -> %s\n", buf, ok ? "ok" : "FAIL");
  }
}
```
Notes: `alarm()` is called every loop, so the buzzer works with no internet. The 32-sample ADC averaging takes ~64 ms per loop, which is fine. Add temp/humidity to the JSON only if the sensor exists. Prefer `delay`-free reading if the buzzer pattern stutters; use a timer.

---

## 7. Definition of done (per rung)

- [ ] Serial shows `... -> ok` every 5 s.
- [ ] MQTT test client in AWS console shows the JSON on `angithi/room-01/telemetry`.
- [ ] After the backend stack is deployed: dashboard graph for `room-01` moves when you turn the pot / expose the sensor.
- [ ] Unplug Wi-Fi: buzzer still sounds when you push the value above 100. Reconnect: publishing resumes within 30 s by itself.
- [ ] Device runs 30 minutes without rebooting or hanging.
- [ ] Values and thresholds logged in a note: *what stimulus gives what ppm on this sensor*. The software team uses it for the demo script.

## 8. Failure playbook

| Symptom | Likely cause / fix |
|---|---|
| `mqtt rc=-2` or connect fails | Wrong endpoint, cert/key swapped, device policy missing, clock not synced (check NTP), or port 8883 blocked → use hotspot |
| `rc=5` | Not authorized → policy ARN or Thing name does not match `DEVICE_ID` |
| Publishes "ok" but nothing in console | Topic typo. Must be exactly `angithi/room-01/telemetry` |
| ADC readings jump around / read zero when Wi-Fi on | You used an ADC2 pin → move to GPIO34/35/32/33 |
| ESP32 brownouts/reboots | Weak USB supply → power bank/adapter ≥ 1 A, short cable |
| MQ-7 reads huge at start | Not warmed up → wait 5+ min |
| Reading never goes down after stimulus | Metal-oxide recovery is slow → fan it, wait; plan the video around this |

## 9. Handoff to the team
Message the team: (1) what rung you're on, (2) the endpoint, (3) what stimulus → what ppm, (4) a photo of the rig. **Never send the cert/key files over chat. Store them offline and re-download/rotate if leaked.**
