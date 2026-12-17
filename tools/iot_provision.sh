#!/usr/bin/env bash
# Create the IoT Thing + certificate + angithi-wokwi-policy for one device (default room-01).
# NOT in the SAM template on purpose (hw_integration_guide: Shreya's policy, no duplicates).
# Usage: AWS_PROFILE=angithi tools/iot_provision.sh [deviceId]
# Output: certs in ~/angithi-certs/<deviceId>/ (OUTSIDE the repo; never commit, never paste in chat).
set -euo pipefail
DEVICE="${1:-room-01}"
REGION="${AWS_REGION:-us-east-1}"
POLICY="angithi-wokwi-policy"
OUT="$HOME/angithi-certs/$DEVICE"
ACCT=$(aws sts get-caller-identity --query Account --output text)

if aws iot describe-thing --thing-name "$DEVICE" --region "$REGION" >/dev/null 2>&1; then
  echo "Thing $DEVICE already exists. Not creating a second certificate."
  echo "(To redo: deactivate+delete the old cert and the thing first, see docs/09 teardown.)"
  exit 0
fi

POLICY_DOC=$(cat <<JSON
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":"iot:Connect",
  "Resource":"arn:aws:iot:$REGION:$ACCT:client/\${iot:Connection.Thing.ThingName}"},
 {"Effect":"Allow","Action":"iot:Publish",
  "Resource":"arn:aws:iot:$REGION:$ACCT:topic/angithi/\${iot:Connection.Thing.ThingName}/telemetry"}]}
JSON
)
aws iot get-policy --policy-name "$POLICY" --region "$REGION" >/dev/null 2>&1 \
  || aws iot create-policy --policy-name "$POLICY" --policy-document "$POLICY_DOC" --region "$REGION" >/dev/null

aws iot create-thing --thing-name "$DEVICE" --region "$REGION" >/dev/null
mkdir -p "$OUT"; chmod 700 "$OUT"
CERT_ARN=$(aws iot create-keys-and-certificate --set-as-active --region "$REGION" \
  --certificate-pem-outfile "$OUT/device.pem.crt" \
  --private-key-outfile "$OUT/private.pem.key" \
  --public-key-outfile "$OUT/public.pem.key" --query certificateArn --output text)
chmod 600 "$OUT"/*
aws iot attach-policy --policy-name "$POLICY" --target "$CERT_ARN" --region "$REGION"
aws iot attach-thing-principal --thing-name "$DEVICE" --principal "$CERT_ARN" --region "$REGION"
curl -fsS https://www.amazontrust.com/repository/AmazonRootCA1.pem -o "$OUT/AmazonRootCA1.pem"
ENDPOINT=$(aws iot describe-endpoint --endpoint-type iot:Data-ATS --region "$REGION" --query endpointAddress --output text)
echo "Thing:    $DEVICE"
echo "Policy:   $POLICY"
echo "Endpoint: $ENDPOINT"
echo "Files:    $OUT  (device.pem.crt, private.pem.key, AmazonRootCA1.pem)"
