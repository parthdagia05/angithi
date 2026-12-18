#!/usr/bin/env bash
# Fire one danger alert on room-02 (simulator), wait for the demo workflow, show the steps, then reset.
# Needs NotifyEnabled=true to actually send. Usage: tools/test_alert.sh [ApiBaseUrl]
set -euo pipefail
API="${1:-$(aws cloudformation describe-stacks --profile "${AWS_PROFILE:-angithi}" --region "${AWS_REGION:-us-east-1}" --stack-name angithi --query "Stacks[0].Outputs[?OutputKey=='ApiBaseUrl'].OutputValue" --output text)}"
ID=$(curl -s -X POST "$API/readings" -H 'content-type: application/json' -d '{"deviceId":"room-02","co_ppm":150}' | python3 -c "import sys,json;print(json.load(sys.stdin)['alertId'])")
echo "alert $ID started; waiting ~40 s for the 15 s + 15 s escalation (do NOT press ack if you want to see Step 2 and 3)..."
sleep 40
curl -s "$API/alerts/$ID" | python3 -c "
import sys,json
a=json.load(sys.stdin); print('status:',a['status'])
for s in a['steps']: print(' ',s['step'],s['action'],s.get('channel','-'),'sent' if s.get('ok') else 'NOT sent '+str(s.get('error') or s.get('note') or ''))"
curl -s -X POST "$API/readings" -H 'content-type: application/json' -d '{"deviceId":"room-02","co_ppm":5}' >/dev/null && echo "room-02 reset to 5 ppm"
