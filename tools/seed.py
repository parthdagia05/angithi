#!/usr/bin/env python3
"""Seed rooms room-01 / room-02. Contacts come from env vars only (never git).
Usage: AWS_PROFILE=angithi python tools/seed.py        (needs: pip install boto3)
Optional env: FAMILY_PHONE, EMERGENCY_PHONE, FAMILY_EMAIL, EMERGENCY_EMAIL, FAMILY_TELEGRAM_CHAT, EMERGENCY_TELEGRAM_CHAT
Tip: `set -a; source .env.secrets; set +a; python tools/seed.py` loads them from the git-ignored file."""
import os
import boto3

ROOMS = {"room-01": "Bedroom", "room-02": "Simulator room"}
ENV_FIELDS = {"familyPhone": "FAMILY_PHONE", "emergencyPhone": "EMERGENCY_PHONE",
              "familyEmail": "FAMILY_EMAIL", "emergencyEmail": "EMERGENCY_EMAIL",
              "telegramChatFamily": "FAMILY_TELEGRAM_CHAT", "telegramChatEmergency": "EMERGENCY_TELEGRAM_CHAT"}

table = boto3.resource("dynamodb").Table(os.getenv("TABLE_ROOMS", "angithi-rooms"))
for device_id, name in ROOMS.items():
    # update_item (not put) so re-running never wipes lastTs / activeAlertId
    sets, vals = ["#n=:n"], {":n": name}
    for attr, env in ENV_FIELDS.items():
        if os.getenv(env):
            sets.append(f"{attr}=:{attr}")
            vals[f":{attr}"] = os.environ[env]
    table.update_item(Key={"deviceId": device_id}, UpdateExpression="SET " + ", ".join(sets),
                      ExpressionAttributeNames={"#n": "name"}, ExpressionAttributeValues=vals)
    print("seeded", device_id)
