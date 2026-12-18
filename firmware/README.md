# Angithi firmware (ESP32 / Wokwi): setup and deployment (ESP32 in Wokwi -> AWS IoT Core)

CO values are SIMULATED (potentiometer). Every payload carries `"source":"simulator"`.

## Files
| File | Purpose |
|---|---|
| `sketch.ino` | firmware: sensors, alarm (loop, core 1), Wi-Fi/NTP, MQTT task (core 0) |
| `config.h` | pins, thresholds, timers, MQTT settings. No secrets. |
| `logic.h` | pure logic (levels, alarm, payload builder); host-tested |
| `secrets.example.h` | placeholders only. Copy to `secrets.h` for real credentials. |
| `tools/preflight.py` | read-only pre-flight checks (`--aws` adds read-only AWS queries) |

## Contract (docs/03)
Topic `angithi/room-01/telemetry`, QoS 0, every 5 s, <= 512 B:
`{"deviceId":"room-01","ts":<unix|0>,"co_ppm":150.0,"temp_c":9.5,"humidity":61.0,"fw":"1.0.0","source":"simulator"}`
`ts` is 0 until NTP syncs (backend stamps receive time). temp/humidity are omitted if the DHT22 read is invalid.

## One-time AWS setup (console, region us-east-1; you do this, it needs the key download)
1. IoT Core > Security > Policies > `angithi-wokwi-policy`: confirm it allows `iot:Connect`
   (client id `room-01`) and `iot:Publish` on `topic/angithi/room-01/telemetry`.
2. IoT Core > Manage > Things > Create `room-01` > auto-generate certificate (Active) >
   attach `angithi-wokwi-policy`. Download device cert + private key (key is shown ONCE) and Amazon Root CA 1.
3. IoT Core > Settings: copy the device data endpoint.

## Credentials in the firmware
1. In the PRIVATE Wokwi project add a tab `secrets.h` (copy of `secrets.example.h`).
2. Set `SECRETS_ARE_PLACEHOLDERS 0`; fill endpoint, Root CA, device cert, private key.
3. Never commit/share `secrets.h`, *.pem, *.key, *.crt (all git-ignored). Delete the tab after demos.

## AWS CLI (optional, for read-only checks)
1. Installed with `winget install Amazon.AWSCLI`.
2. Needs an access key for `shreya-iot` (your IAM user cannot create its own with AWSIoTFullAccess only:
   ask Parth to create one, or to add self-service key permission). Send it to you privately.
3. In YOUR terminal (not in any chat): `aws configure` -> region `us-east-1`, output `json`.
4. `python -I tools/preflight.py --aws`

## Test run (pot below 35 ppm for the first run)
1. MQTT test client > subscribe `angithi/+/telemetry`.
2. Run Wokwi. Expect, in order: `[WiFi] Connected!`, `[NTP] Time synchronized`,
   `[MQTT] connect() succeeded in N ms`, then `[PUB] ... -> OK` every 5 s.
3. Message appears in the MQTT test client with the fields above.
4. Backend owner confirms Lambda log + `angithi-readings` item for room-01. Then dashboard.

## MQTT state codes (PubSubClient)
-4 timeout, -3 connection lost, -2 TCP/TLS connect failed, -1 disconnected, 5 unauthorized.
AWS often drops the link on a policy denial, so a policy problem can show as -2/-3/-4 too.
Check in order: clock synced, endpoint, Root CA, certificate Active and attached to policy, policy Connect/Publish.

## Status (honest)
Verified: pure logic (62 host checks), static firmware preflight.
NOT verified: ESP32 compile, Wokwi run, TLS handshake in Wokwi, AWS resources, rule/Lambda/DynamoDB, any published message.

## Verified live (read-only, 2026-12-18, profile `angithi`, account <account-id>)
- Policy `angithi-wokwi-policy` uses `${iot:Connection.Thing.ThingName}` for Connect and Publish: the client id must equal the Thing name (`room-01`) and the certificate must be attached to that Thing.
- Rule `angithi_telemetry_rule` enabled (`SELECT *, topic(2) AS topicDeviceId FROM 'angithi/+/telemetry'`) -> Lambda `angithi-ingest` (python3.12, Active, IoT may invoke).
- DynamoDB `angithi-rooms` / `angithi-readings` / `angithi-alerts` ACTIVE; `room-01` seeded.
- Thing `room-01` already has one ACTIVE certificate (not ours: no private key). Add our own with
  `python -I tools/aws_provision.py --account <id> --add-cert` (dry run), then `--apply` once approved.
- Still NOT verified: any real publish, Lambda execution, DynamoDB reading row.
- Publishing 150 ppm repeatedly creates a new alert about every 25 s (demo mode). Keep the pot low for tests.

## Host tests (pure logic, no ESP32 needed)
`logic.h` has no Arduino dependencies. From the repo root, with any C++17 compiler:
`g++ -std=c++17 -Wall -Wextra firmware/tests/test_logic.cpp -o test_logic && ./test_logic`
Last result (compiled to wasm32-wasi and run in Node because the dev laptop blocked native exes): 62 checks, 0 failures.

## Policy name
The deployed IoT policy is `angithi-wokwi-policy` (created by hand). docs/04 and docs/05 still say `angithi-device-policy`.
