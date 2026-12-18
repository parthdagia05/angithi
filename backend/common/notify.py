"""Notifications (contract §5). send() NEVER raises; a failed channel must not kill the workflow.
Honours NOTIFY_ENABLED=false (log only). Only contacts stored on the room row are used (allow-list)."""
import json
import os
import smtplib
import urllib.request
from email.message import EmailMessage

import boto3

from common.alerts import mask_phone

FIELDS = {  # who -> channel -> room attribute
    "family": {"sms": "familyPhone", "telegram": "telegramChatFamily", "email": "familyEmail"},
    "emergency": {"sms": "emergencyPhone", "telegram": "telegramChatEmergency", "email": "emergencyEmail"},
}


def build_message(room_name: str, ppm, alert_id: str, status_word: str = "DANGER") -> str:
    """ppm=None means a photo-triggered alert: say 'risk factors', never invent a CO number (CLAUDE.md rule 4)."""
    link = f"\nOpen: {os.environ['APP_URL'].rstrip('/')}/family?alert={alert_id}" if os.environ.get("APP_URL") else ""
    head = (f"{room_name} CO ≈ {ppm} ppm ({status_word})" if ppm is not None
            else f"{room_name}: photo check found high CO risk factors (not a CO measurement)")
    return (f"🚨 Angithi: {head}. Nobody has responded.\n"
            f"कमरे में कार्बन मोनोऑक्साइड ख़तरनाक स्तर पर है। तुरंत जाँचें।{link}")


def _telegram(chat_id: str, text: str) -> None:
    token = boto3.client("ssm").get_parameter(Name="/angithi/telegram_token", WithDecryption=True)["Parameter"]["Value"]
    req = urllib.request.Request(f"https://api.telegram.org/bot{token}/sendMessage",
                                 data=json.dumps({"chat_id": chat_id, "text": text}).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    urllib.request.urlopen(req, timeout=8).read()


def _smtp(to_addr: str, text: str) -> None:
    """Gmail (or any STARTTLS SMTP) using SSM /angithi/smtp = {"host","port","user","password"}. Never logs them."""
    cfg = json.loads(boto3.client("ssm").get_parameter(Name="/angithi/smtp", WithDecryption=True)["Parameter"]["Value"])
    msg = EmailMessage()
    msg["Subject"] = "Angithi alert"
    msg["From"] = f"Angithi alerts <{cfg['user']}>"
    msg["To"] = to_addr
    msg.set_content(text)
    with smtplib.SMTP(cfg.get("host", "smtp.gmail.com"), int(cfg.get("port", 587)), timeout=10) as s:
        s.starttls()
        s.login(cfg["user"], cfg["password"])
        s.send_message(msg)


def mask_email(addr: str) -> str:
    name, _, domain = (addr or "").partition("@")
    return f"{name[:1]}***@{domain}" if domain else "***"


def send(room: dict, who: str, text: str) -> list:
    if os.environ.get("NOTIFY_ENABLED", "false").lower() != "true":
        print(json.dumps({"notify": "disabled", "who": who, "device": room.get("deviceId")}))
        return [{"channel": "disabled", "to": None, "ok": False, "note": "NOTIFY_ENABLED=false, nothing was sent"}]
    results = []
    for ch in [c.strip() for c in os.environ.get("NOTIFY_CHANNELS", "telegram,email").split(",") if c.strip()]:
        attr = FIELDS[who].get(ch)
        target = room.get(attr) if attr else None
        try:
            if ch == "email" and os.environ.get("EMAIL_PROVIDER", "sns").lower() == "smtp":
                if not target:  # allow-list: only the address stored on the room row
                    results.append({"channel": ch, "to": None, "ok": False, "error": "no_contact"})
                else:
                    _smtp(target, text)
                    results.append({"channel": ch, "to": mask_email(target), "ok": True})
            elif ch == "email":  # SNS topic: its confirmed subscribers are the allow-list
                boto3.client("sns").publish(TopicArn=os.environ["TOPIC_EMAIL"], Subject="Angithi alert", Message=text)
                results.append({"channel": ch, "to": "email topic", "ok": True})
            elif not target:
                results.append({"channel": ch, "to": None, "ok": False, "error": "no_contact"})
            elif ch == "sms":
                boto3.client("sns").publish(PhoneNumber=target, Message=text)
                results.append({"channel": ch, "to": mask_phone(target), "ok": True})
            elif ch == "telegram":
                _telegram(target, text)
                results.append({"channel": ch, "to": "telegram chat", "ok": True})
            else:
                results.append({"channel": ch, "to": None, "ok": False, "error": "unknown_channel"})
        except Exception as e:
            print(json.dumps({"notify_error": ch, "type": type(e).__name__}))  # never log tokens/numbers
            results.append({"channel": ch, "to": mask_phone(target) if ch == "sms" and target else None,
                            "ok": False, "error": type(e).__name__})
    return results
