#!/usr/bin/env python3
"""Clear rooms.activeAlertId for all rooms (use when testing leaves an alert stuck).
Usage: AWS_PROFILE=angithi python tools/reset.py   (needs: pip install boto3 'botocore[crt]')"""
import os
import boto3

t = boto3.resource("dynamodb").Table(os.getenv("TABLE_ROOMS", "angithi-rooms"))
for item in t.scan(ProjectionExpression="deviceId, activeAlertId")["Items"]:
    t.update_item(Key={"deviceId": item["deviceId"]}, UpdateExpression="REMOVE activeAlertId")
    print("cleared", item["deviceId"], item.get("activeAlertId", ""))
