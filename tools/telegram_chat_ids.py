#!/usr/bin/env python3
"""List Telegram chats that messaged the bot, so you can copy chat ids into .env.secrets.
Each person must first open the bot and press Start (or send any message). Telegram only keeps these ~24 h.
Usage: AWS_PROFILE=angithi python3 tools/telegram_chat_ids.py
Chat ids are personal: do not paste them in git or chat. (stdlib + aws cli only)"""
import json, os, subprocess, urllib.request

env = dict(os.environ, AWS_PROFILE=os.getenv("AWS_PROFILE", "angithi"))
tok = subprocess.run(["aws", "ssm", "get-parameter", "--name", "/angithi/telegram_token", "--with-decryption",
                      "--query", "Parameter.Value", "--output", "text", "--region", os.getenv("AWS_REGION", "us-east-1")],
                     capture_output=True, text=True, env=env)
if tok.returncode:
    raise SystemExit("Token not in SSM yet: run tools/store_telegram_token.sh first.")
data = json.loads(urllib.request.urlopen(f"https://api.telegram.org/bot{tok.stdout.strip()}/getUpdates", timeout=20).read())
chats = {}
for u in data.get("result", []):
    m = u.get("message") or u.get("my_chat_member") or {}
    c = m.get("chat")
    if c:
        chats[c["id"]] = (c.get("first_name") or c.get("title") or "?", c.get("username") or "-", c.get("type"))
if not chats:
    print("No messages yet. Open the bot in Telegram, press Start, then run this again.")
for cid, (name, user, typ) in chats.items():
    print(f"chat id {cid:>14}   name: {name}   @{user}   ({typ})")
