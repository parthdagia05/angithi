"""Hindi voice for the Step 1 warning (docs/06 §2). Cached in S3 by hash. Never raises."""
import hashlib
import json
import os

import boto3

ALERT_TEXT_HI = ("सावधान! आपके कमरे में कार्बन मोनोऑक्साइड का स्तर ख़तरनाक है। "
                 "कृपया तुरंत खिड़की और दरवाज़ा खोलें, अंगीठी या हीटर बंद करें, और ताज़ी हवा में बाहर जाएँ।")


def to_ssml(text: str) -> str:
    parts = [p.strip() for p in text.replace("।", "।|").split("|") if p.strip()]
    return "<speak>" + '<break time="400ms"/>'.join(parts) + "</speak>"


def synth_to_s3(text: str):
    """Returns the S3 key of the mp3, or None if Polly/S3 failed (UI falls back to browser speech)."""
    voice = os.environ.get("POLLY_VOICE", "Kajal")
    engine = os.environ.get("POLLY_ENGINE", "neural")
    key = "audio/" + hashlib.sha1(f"{text}|{voice}|{engine}".encode()).hexdigest() + ".mp3"
    bucket = os.environ["BUCKET_MEDIA"]
    try:
        s3 = boto3.client("s3")
        try:
            s3.head_object(Bucket=bucket, Key=key)
            return key
        except s3.exceptions.ClientError:
            pass
        audio = boto3.client("polly").synthesize_speech(
            Text=to_ssml(text), TextType="ssml", VoiceId=voice, Engine=engine,
            LanguageCode="hi-IN", OutputFormat="mp3")["AudioStream"].read()
        s3.put_object(Bucket=bucket, Key=key, Body=audio, ContentType="audio/mpeg")
        return key
    except Exception as e:
        print(json.dumps({"error": "polly_failed", "type": type(e).__name__, "msg": str(e)}))
        return None
