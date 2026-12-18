#!/usr/bin/env bash
# Move the Gemini key from .env.secrets into AWS SSM (SecureString /angithi/gemini_key).
# Usage: tools/store_gemini_key.sh      (AWS_PROFILE defaults to angithi)
# The key is never printed. Afterwards the script blanks the key in .env.secrets.
set -euo pipefail
cd "$(dirname "$0")/.."
FILE=".env.secrets"
KEY=$(grep -E '^GEMINI_API_KEY=' "$FILE" | head -1 | cut -d= -f2- | tr -d '"'"'"' \r\n')
if [ -z "$KEY" ]; then echo "No key found: paste it after GEMINI_API_KEY= in $FILE first."; exit 1; fi
aws ssm put-parameter --profile "${AWS_PROFILE:-angithi}" --region "${AWS_REGION:-us-east-1}" \
  --name /angithi/gemini_key --type SecureString --overwrite --value "$KEY" >/dev/null
sed -i '' 's/^GEMINI_API_KEY=.*/GEMINI_API_KEY=/' "$FILE"
echo "Stored in SSM as /angithi/gemini_key (key removed from $FILE)."
