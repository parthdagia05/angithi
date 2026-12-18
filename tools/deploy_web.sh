#!/usr/bin/env bash
# Build web/ and deploy it to the Amplify app "ember-watch" (manual deployment, no Git connection needed).
# Usage: AWS_PROFILE=angithi tools/deploy_web.sh      Needs web/.env.local (VITE_API_BASE=<ApiBaseUrl>, VITE_USE_MOCK=false).
set -euo pipefail
cd "$(dirname "$0")/../web"
export AWS_PROFILE="${AWS_PROFILE:-angithi}" AWS_REGION="${AWS_REGION:-us-east-1}"
APP=$(aws amplify list-apps --query "apps[?name=='ember-watch'].appId | [0]" --output text)
[ "$APP" != "None" ] || { echo "No Amplify app named ember-watch. Create it first (see docs/ENDPOINTS.md)."; exit 1; }
npm run build
TMP=$(mktemp -d); (cd dist && zip -qr "$TMP/dist.zip" .)
R=$(aws amplify create-deployment --app-id "$APP" --branch-name main --output json)
JOB=$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin)['jobId'])")
curl -fsS -o /dev/null -X PUT -H "Content-Type: application/zip" --data-binary @"$TMP/dist.zip" "$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin)['zipUploadUrl'])")"
aws amplify start-deployment --app-id "$APP" --branch-name main --job-id "$JOB" >/dev/null
for _ in $(seq 1 30); do
  S=$(aws amplify get-job --app-id "$APP" --branch-name main --job-id "$JOB" --query "job.summary.status" --output text)
  [ "$S" = "SUCCEED" ] && { echo "Deployed: https://main.$APP.amplifyapp.com"; exit 0; }
  [ "$S" = "FAILED" ] && { echo "Deployment failed"; exit 1; }
  sleep 4
done
echo "Timed out waiting for the deployment"; exit 1
