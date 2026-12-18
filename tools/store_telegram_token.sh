#!/usr/bin/env bash
# Move the Telegram bot token from .env.secrets into SSM (SecureString /angithi/telegram_token),
# check it with Telegram (getMe), then blank it in the file. The token is never printed.
set -euo pipefail
cd "$(dirname "$0")/.."
TOKEN=$(grep -E '^TELEGRAM_BOT_TOKEN=' .env.secrets | head -1 | cut -d= -f2- | tr -d '"'"'"' \r\n')
if [ -z "$TOKEN" ]; then echo "Paste the token after TELEGRAM_BOT_TOKEN= in .env.secrets first."; exit 1; fi
TG_TOKEN="$TOKEN" python3 - <<'PY'
import json, os, urllib.request, urllib.error
t = os.environ["TG_TOKEN"]
try:
    me = json.loads(urllib.request.urlopen(f"https://api.telegram.org/bot{t}/getMe", timeout=15).read())["result"]
    print(f"Token OK. Bot: @{me['username']}  (everyone who should get alerts must open it and press Start)")
except urllib.error.HTTPError as e:
    raise SystemExit(f"Telegram rejected the token (HTTP {e.code}). Check you copied the whole token from BotFather.")
PY
aws ssm put-parameter --profile "${AWS_PROFILE:-angithi}" --region "${AWS_REGION:-us-east-1}" \
  --name /angithi/telegram_token --type SecureString --overwrite --value "$TOKEN" >/dev/null
sed -i '' 's/^TELEGRAM_BOT_TOKEN=.*/TELEGRAM_BOT_TOKEN=/' .env.secrets
echo "Stored in SSM as /angithi/telegram_token (token removed from .env.secrets)."
