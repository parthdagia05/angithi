#!/usr/bin/env bash
# Subscribe an address to the alert email topic. AWS then emails a confirmation link: it must be clicked.
# Usage: tools/subscribe_email.sh someone@example.com
set -euo pipefail
[ $# -eq 1 ] || { echo "Usage: $0 <email>"; exit 1; }
ARN=$(aws cloudformation describe-stacks --profile "${AWS_PROFILE:-angithi}" --region "${AWS_REGION:-us-east-1}" \
  --stack-name angithi --query "Stacks[0].Outputs[?OutputKey=='EmailTopicArn'].OutputValue" --output text)
aws sns subscribe --profile "${AWS_PROFILE:-angithi}" --region "${AWS_REGION:-us-east-1}" \
  --topic-arn "$ARN" --protocol email --notification-endpoint "$1" --query SubscriptionArn --output text
echo "Check the inbox (and spam) for 'AWS Notification - Subscription Confirmation' and click Confirm."
