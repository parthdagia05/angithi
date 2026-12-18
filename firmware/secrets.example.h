#pragma once
// ============================================================
// secrets.example.h : PLACEHOLDERS ONLY. Safe to share and commit.
//
// To use real AWS credentials (Phase B):
//   1. Copy this file to "secrets.h" (same folder / Wokwi tab).
//   2. Replace every placeholder below.
//   3. NEVER share, commit, screenshot or paste secrets.h anywhere.
//      secrets.h is git-ignored. Keep the Wokwi project that contains
//      it private, or delete the file after recording.
//
// The sketch includes secrets.h if it exists, otherwise this file,
// so the firmware always compiles without real credentials.
// ============================================================

// 1 = these are placeholders (the firmware must NOT try to connect to AWS).
// In your real secrets.h set this to 0.
#define SECRETS_ARE_PLACEHOLDERS 1

// AWS IoT Core > Settings > Device data endpoint (not a secret, but environment specific)
#define AWS_IOT_ENDPOINT "REPLACE_WITH_YOUR-ats.iot.us-east-1.amazonaws.com"
#define AWS_IOT_PORT     8883

// Amazon Root CA 1 (public certificate, downloaded from AWS)
static const char AWS_ROOT_CA[] PROGMEM = R"EOF(
-----BEGIN CERTIFICATE-----
PLACEHOLDER_REPLACE_WITH_AMAZON_ROOT_CA_1
-----END CERTIFICATE-----
)EOF";

// Device certificate for Thing "room-01" (xxxx-certificate.pem.crt)
static const char AWS_DEVICE_CERT[] PROGMEM = R"EOF(
-----BEGIN CERTIFICATE-----
PLACEHOLDER_REPLACE_WITH_DEVICE_CERTIFICATE
-----END CERTIFICATE-----
)EOF";

// Device private key (xxxx-private.pem.key). This is the sensitive one.
static const char AWS_DEVICE_KEY[] PROGMEM = R"EOF(
-----BEGIN RSA PRIVATE KEY-----
PLACEHOLDER_REPLACE_WITH_DEVICE_PRIVATE_KEY
-----END RSA PRIVATE KEY-----
)EOF";
